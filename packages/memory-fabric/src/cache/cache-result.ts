/**
 * CacheLookupStatus — the outcome of a cache lookup.
 *
 *  - `hit`:   the key was found and the value is current
 *  - `miss`:  the key was not found
 *  - `stale`: the key was found but the value has expired
 *
 * This is a PURE contract. No wall-clock, no TTL evaluation,
 * no storage implementation.
 */
export type CacheLookupStatus = 'hit' | 'miss' | 'stale';

/**
 * CacheLookupResult — the result of looking up a key in a cache store.
 *
 * Generic over the value type V. When status is 'hit' or 'stale',
 * the `value` field is populated. When 'miss', it is undefined.
 */
export interface CacheLookupResult<V> {
  readonly status: CacheLookupStatus;
  readonly value?: V;
  readonly diagnostics?: readonly string[];
}

/**
 * Returns true if the cache lookup was a hit (value is current).
 */
export function isCacheLookupHit<V>(result: CacheLookupResult<V>): boolean {
  return result.status === 'hit';
}

/**
 * Returns true if the cache lookup resulted in a miss (key not found).
 */
export function isCacheLookupMiss<V>(result: CacheLookupResult<V>): boolean {
  return result.status === 'miss';
}

/**
 * Returns true if the cache lookup found a stale entry.
 */
export function isCacheLookupStale<V>(result: CacheLookupResult<V>): boolean {
  return result.status === 'stale';
}
