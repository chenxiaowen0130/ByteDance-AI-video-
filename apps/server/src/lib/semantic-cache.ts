/**
 * In-memory semantic cache for idempotent LLM calls.
 *
 * Cache key = SHA-256 hash of (messages + modelName).
 * Useful for endpoints like /viral/analyze and /compliance/check where
 * identical inputs should produce identical outputs.
 *
 * Production: swap for a Redis-backed implementation so cache is shared
 * across server instances.
 */

import { createHash } from 'crypto';

interface CacheEntry {
  response: string;
  createdAt: number;
  ttlMs: number;
}

class SemanticCache {
  private store = new Map<string, CacheEntry>();
  private readonly maxEntries: number;

  constructor(maxEntries = 500) {
    this.maxEntries = maxEntries;
  }

  keyFromMessages(messages: Array<{ role: string; content: string }>, modelName: string): string {
    const normalized = JSON.stringify({ messages, modelName });
    return createHash('sha256').update(normalized).digest('hex');
  }

  get(key: string): string | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() - entry.createdAt > entry.ttlMs) {
      this.store.delete(key);
      return null;
    }
    return entry.response;
  }

  set(key: string, response: string, ttlMs = 1000 * 60 * 60): void {
    // Evict oldest entry if at capacity (Map iterates in insertion order)
    if (this.store.size >= this.maxEntries) {
      const first = this.store.keys().next().value;
      if (first) this.store.delete(first);
    }
    this.store.set(key, { response, createdAt: Date.now(), ttlMs });
  }

  invalidate(key: string): void {
    this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }

  get size(): number {
    return this.store.size;
  }
}

export const semanticCache = new SemanticCache();
