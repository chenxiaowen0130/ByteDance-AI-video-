import type { CacheLookupResult } from './cache-result';
import type { CacheEntry } from './cache-entry';

/**
 * CacheStore — a generic, synchronous, in-memory cache protocol.
 *
 * Implementations store key-value pairs and provide lookup, insertion,
 * deletion, and size operations. This is a PURE CONTRACT — no actual
 * storage, no I/O, no wall-clock, no eviction policy is enforced here.
 *
 * Generic over:
 *  - K: cache key type
 *  - V: stored value type
 */
export interface CacheStore<K, V> {
  /**
   * Looks up a key in the cache.
   * Returns a CacheLookupResult indicating hit, miss, or stale.
   */
  get(key: K): CacheLookupResult<V>;

  /**
   * Stores an entry in the cache. Overwrites any existing entry
   * with the same key.
   */
  set(entry: CacheEntry<K, V>): void;

  /**
   * Deletes an entry by key.
   * Returns true if the entry existed and was removed.
   */
  delete(key: K): boolean;

  /**
   * Returns true if the cache contains an entry for the given key.
   * A stale entry counts as "present" for has() — the key exists
   * even if the value has expired.
   */
  has(key: K): boolean;

  /**
   * Removes all entries from the cache.
   */
  clear(): void;

  /**
   * Returns the total number of entries in the cache,
   * including stale entries.
   */
  size(): number;
}
