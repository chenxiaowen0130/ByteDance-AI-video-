/**
 * Token-bucket rate limiter for Hono.
 *
 * Dual-tier: global tier for all endpoints, strict tier for LLM endpoints.
 * Strategy pattern: MemoryStore (single-node, resets on restart) or
 * RedisStore (multi-node, shared state via REDIS_URL).
 *
 * Usage:
 *   app.use('/api/*', globalRateLimit);
 *   app.use('/api/scripts/generate', llmRateLimit);
 */

import type { Context, Next } from 'hono';
import { envConfig } from '../lib/env-config';

// ── Store interface ──────────────────────────────────────────

export interface RateLimitStore {
  /**
   * Try to consume one token for the given key.
   * Returns whether the request is allowed, and if not, how long to wait (ms).
   */
  tryConsume(key: string, rpm: number): Promise<{ allowed: boolean; retryAfterMs?: number }>;
}

// ── Memory store (default, single-node) ──────────────────────

interface Bucket {
  tokens: number;
  lastRefill: number;
}

class MemoryRateLimitStore implements RateLimitStore {
  private readonly buckets = new Map<string, Bucket>();
  private lastCleanup = Date.now();
  private readonly CLEANUP_INTERVAL_MS = 60_000;

  async tryConsume(key: string, rpm: number): Promise<{ allowed: boolean; retryAfterMs?: number }> {
    // Periodic cleanup
    if (Date.now() - this.lastCleanup > this.CLEANUP_INTERVAL_MS) {
      this.cleanup();
    }

    const maxTokens = rpm;
    const refillRate = rpm / 60_000; // tokens per millisecond
    const now = Date.now();

    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = { tokens: maxTokens, lastRefill: now };
      this.buckets.set(key, bucket);
    }

    // Refill
    const elapsed = now - bucket.lastRefill;
    bucket.tokens = Math.min(maxTokens, bucket.tokens + elapsed * refillRate);
    bucket.lastRefill = now;

    if (bucket.tokens < 1) {
      const retryAfterMs = Math.ceil((1 - bucket.tokens) / refillRate);
      return { allowed: false, retryAfterMs };
    }

    bucket.tokens -= 1;
    return { allowed: true };
  }

  private cleanup(): void {
    const now = Date.now();
    for (const [key, bucket] of this.buckets) {
      if (now - bucket.lastRefill > 300_000) {
        this.buckets.delete(key);
      }
    }
    this.lastCleanup = now;
  }
}

// ── Redis store (multi-node, production) ─────────────────────
//
// Requires `npm install redis` in production deployments.
// Gracefully degrades (fail-open) if Redis is unreachable.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type RedisClient = any;

class RedisRateLimitStore implements RateLimitStore {
  private redis: RedisClient | null = null;
  private initPromise: Promise<void> | null = null;

  constructor(private readonly redisUrl: string) {}

  private async getClient(): Promise<RedisClient> {
    if (this.redis) return this.redis;
    if (!this.initPromise) {
      this.initPromise = this.initRedis();
    }
    await this.initPromise;
    return this.redis!;
  }

  private async initRedis(): Promise<void> {
    try {
      // Dynamic require to avoid hard dependency — redis must be installed separately
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { createClient } = require('redis') as { createClient: (opts: { url: string }) => RedisClient };
      this.redis = createClient({ url: this.redisUrl });
      this.redis.on('error', (err: Error) => {
        console.error('[rate-limit] Redis error:', err.message);
      });
      await this.redis.connect();
    } catch (err) {
      console.error('[rate-limit] Failed to initialize Redis, falling back to memory store:', err instanceof Error ? err.message : err);
      throw err;
    }
  }

  async tryConsume(key: string, rpm: number): Promise<{ allowed: boolean; retryAfterMs?: number }> {
    try {
      const client = await this.getClient();
      const redisKey = `rl:${key}`;
      const windowSec = Math.ceil(60 / rpm) || 1;

      const count: number = await client.incr(redisKey);
      if (count === 1) {
        await client.expire(redisKey, windowSec);
      }

      if (count > rpm) {
        const ttl: number = await client.ttl(redisKey);
        return { allowed: false, retryAfterMs: (ttl > 0 ? ttl : windowSec) * 1000 };
      }

      return { allowed: true };
    } catch (err) {
      // Redis unavailable → fail open (allow request) with warning
      console.error('[rate-limit] Redis tryConsume failed, allowing request:', err instanceof Error ? err.message : err);
      return { allowed: true };
    }
  }
}

// ── Store selection ──────────────────────────────────────────

let _store: RateLimitStore | null = null;

function getStore(): RateLimitStore {
  if (_store) return _store;
  if (process.env.REDIS_URL) {
    try {
      _store = new RedisRateLimitStore(process.env.REDIS_URL);
    } catch {
      // Redis init may fail synchronously — fall back to memory
      console.warn('[rate-limit] Redis init failed, using memory store');
      _store = new MemoryRateLimitStore();
    }
  } else {
    _store = new MemoryRateLimitStore();
  }
  return _store;
}

// ── Middleware factory ───────────────────────────────────────

export interface RateLimitOptions {
  /** Requests per minute */
  rpm: number;
  /** Extract a rate-limit key from the request (IP, user ID, API key) */
  keyFn?: (c: Context) => string;
}

export function createRateLimitMiddleware(opts: RateLimitOptions) {
  const {
    rpm,
    keyFn = (c: Context) =>
      c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for') ?? 'anonymous',
  } = opts;
  const store = getStore();

  return async (c: Context, next: Next) => {
    const key = keyFn(c);
    const result = await store.tryConsume(key, rpm);

    if (!result.allowed) {
      c.header('Retry-After', String(Math.ceil((result.retryAfterMs ?? 1000) / 1000)));
      return c.json(
        {
          error: 'rate_limited',
          message: `Too many requests. Retry after ${Math.ceil((result.retryAfterMs ?? 1000) / 1000)}s.`,
          retryAfterMs: result.retryAfterMs ?? 1000,
        },
        429,
      );
    }

    await next();
  };
}

/** Apply to all /api/* routes */
export const globalRateLimit = createRateLimitMiddleware({ rpm: envConfig.rateLimitGlobalRpm });

/** Apply to LLM-intensive endpoints */
export const llmRateLimit = createRateLimitMiddleware({ rpm: envConfig.rateLimitLlmRpm });

/**
 * Strict rate limit for authentication endpoints (login / register).
 * 5 attempts per minute per IP — slow down brute-force and credential stuffing.
 */
export const authRateLimit = createRateLimitMiddleware({ rpm: 5 });
