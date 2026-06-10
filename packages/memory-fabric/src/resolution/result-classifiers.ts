import type { MaterializationResult } from '../contracts/materialization-result';

/**
 * Returns true if the materialization result is a cache/snapshot/replay/source hit.
 * A 'stale' result is NOT considered a hit (it needs refreshing).
 */
export function isMaterializationHit(result: MaterializationResult): boolean {
  return result.status === 'hit';
}

/**
 * Returns true if the materialization result represents a failure
 * (missed all sources, or an explicit failure).
 */
export function isMaterializationFailure(result: MaterializationResult): boolean {
  return result.status === 'miss' || result.status === 'failed';
}

/**
 * Returns true if the materialization result returned stale data.
 * Stale data may still be usable depending on the resolution policy's allowStale setting.
 */
export function isMaterializationStale(result: MaterializationResult): boolean {
  return result.status === 'stale';
}
