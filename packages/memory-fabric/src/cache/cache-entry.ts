/**
 * CacheEntryMetadata — optional metadata attached to a cache entry.
 *
 * This is a PURE contract. No wall-clock, no storage.
 *
 * `createdSequence` and `expiresSequence` use logical sequence numbers
 * rather than wall-clock timestamps. The cache implementation defines
 * what "now" means in its own sequence space.
 */
export interface CacheEntryMetadata {
  /** Logical sequence number at which this entry was created. */
  readonly createdSequence?: number;

  /** Logical sequence number at which this entry expires. */
  readonly expiresSequence?: number;

  /** Optional tags for grouped invalidation. */
  readonly tags?: readonly string[];
}

/**
 * CacheEntry — a key-value pair with optional metadata.
 *
 * Generic over K (key) and V (value). The key is embedded in the entry
 * so that set() can extract it without a separate parameter.
 */
export interface CacheEntry<K, V> {
  readonly key: K;
  readonly value: V;
  readonly metadata?: CacheEntryMetadata;
}
