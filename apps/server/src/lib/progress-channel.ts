/**
 * Progress channel — unified SSE progress publish/subscribe.
 *
 * - Dev (InMemory queue):  in-process Map of listener callbacks.
 * - Prod (BullMQ + Redis): Redis Pub/Sub so the worker process and multiple
 *   server replicas can all fan-out render progress to SSE clients.
 *
 * Usage:
 *   publishProgress(jobId, { status: 'running', progress: 50 })  // from worker
 *   const unsub = await subscribeProgress(jobId, rawDataCb)       // from SSE handler
 */

import { envConfig } from './env-config';

type Listener = (rawData: string) => void;

// ── In-memory path (dev / InMemory queue adapter) ─────────────────────────

const inMemoryListeners = new Map<string, Set<Listener>>();

function memPublish(jobId: string, payload: string): void {
  const listeners = inMemoryListeners.get(jobId);
  if (listeners) {
    for (const fn of listeners) {
      try { fn(payload); } catch { /* swallow */ }
    }
  }
}

function memSubscribe(jobId: string, fn: Listener): () => void {
  let ls = inMemoryListeners.get(jobId);
  if (!ls) { ls = new Set(); inMemoryListeners.set(jobId, ls); }
  ls.add(fn);
  return () => {
    const s = inMemoryListeners.get(jobId);
    if (s) { s.delete(fn); if (s.size === 0) inMemoryListeners.delete(jobId); }
  };
}

// ── Redis path (prod / BullMQ queue adapter) ──────────────────────────────

// Lazy-initialised once — single init promise prevents concurrent duplicate connections
let _redisPub: import('ioredis').Redis | null = null;
let _redisSub: import('ioredis').Redis | null = null;
const redisListeners = new Map<string, Set<Listener>>();
let _initPromise: Promise<{ pub: import('ioredis').Redis; sub: import('ioredis').Redis }> | null = null;

const CHANNEL_PREFIX = 'render:progress:';

async function ensureRedis(): Promise<{ pub: import('ioredis').Redis; sub: import('ioredis').Redis }> {
  // Return existing connections immediately
  if (_redisPub && _redisSub) return { pub: _redisPub, sub: _redisSub };

  // Serialise concurrent callers onto a single init promise
  if (!_initPromise) {
    _initPromise = (async () => {
      const { default: Redis } = await import('ioredis');
      const opts = { maxRetriesPerRequest: 2, enableReadyCheck: true };

      const pub = new Redis(envConfig.redisUrl, opts);
      const sub = new Redis(envConfig.redisUrl, opts);

      // Wait for both connections — propagate errors so callers can fall back
      await Promise.all([pub.ping(), sub.ping()]);

      sub.on('message', (channel: string, message: string) => {
        const jobId = channel.startsWith(CHANNEL_PREFIX)
          ? channel.slice(CHANNEL_PREFIX.length)
          : channel;
        const ls = redisListeners.get(jobId);
        if (ls) {
          for (const fn of [...ls]) {
            try { fn(message); } catch { /* swallow */ }
          }
        }
      });

      _redisPub = pub;
      _redisSub = sub;
      return { pub, sub };
    })().catch((err) => {
      // Reset so the next caller can retry
      _initPromise = null;
      throw err;
    });
  }

  return _initPromise;
}

async function redisPublish(jobId: string, payload: string): Promise<void> {
  try {
    const { pub } = await ensureRedis();
    await pub.publish(`${CHANNEL_PREFIX}${jobId}`, payload);
  } catch {
    // Non-fatal — SSE clients will fall back to DB polling
  }
}

async function redisSubscribe(jobId: string, fn: Listener): Promise<() => void> {
  const { sub } = await ensureRedis();
  let ls = redisListeners.get(jobId);
  const isNew = !ls;
  if (!ls) { ls = new Set(); redisListeners.set(jobId, ls); }
  ls.add(fn);

  if (isNew) {
    await sub.subscribe(`${CHANNEL_PREFIX}${jobId}`).catch(() => {});
  }

  return async () => {
    const s = redisListeners.get(jobId);
    if (s) {
      s.delete(fn);
      if (s.size === 0) {
        redisListeners.delete(jobId);
        await sub.unsubscribe(`${CHANNEL_PREFIX}${jobId}`).catch(() => {});
      }
    }
  };
}

// ── Public API ────────────────────────────────────────────────────────────

const useRedis = (): boolean => envConfig.queueAdapter === 'bullmq';

/**
 * Publish a progress update for a render job.
 * Fire-and-forget (sync wrapper) so it can be used in non-async contexts.
 */
export function publishProgress(jobId: string, data: object): void {
  const payload = `data: ${JSON.stringify(data)}\n\n`;
  if (useRedis()) {
    redisPublish(jobId, payload).catch(() => {});
  } else {
    memPublish(jobId, payload);
  }
}

/**
 * Subscribe to progress updates for a render job.
 * Returns an async unsubscribe function.
 */
export async function subscribeProgress(jobId: string, fn: Listener): Promise<() => void | Promise<void>> {
  if (useRedis()) {
    return redisSubscribe(jobId, fn);
  }
  return memSubscribe(jobId, fn);
}

/**
 * Clean up all listeners for a job (call after job completes/fails).
 */
export async function cleanupJobChannel(jobId: string): Promise<void> {
  inMemoryListeners.delete(jobId);
  if (useRedis() && _redisSub) {
    redisListeners.delete(jobId);
    await _redisSub.unsubscribe(`${CHANNEL_PREFIX}${jobId}`).catch(() => {});
  }
}
