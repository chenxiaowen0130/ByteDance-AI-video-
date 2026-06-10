import type { SourceKind } from '../contracts/refs';
import type { MaterializationResult } from '../contracts/materialization-result';
import type { CacheLookupResult } from './cache-result';

/**
 * Converts a CacheLookupResult into a MaterializationResult.
 *
 * The `ref` is always a CacheRef. When status is 'hit', the
 * MaterializationResult has status 'hit'. When 'miss', it's 'miss'.
 * When 'stale', it's 'stale'.
 *
 * The `cacheKey` parameter is used to construct the CacheRef.
 * Callers must provide a valid cache ref through their own
 * createCacheRef factory.
 */
export function toMaterializationResult<V>(
  result: CacheLookupResult<V>,
  cacheRefFactory: (key: string) => import('../contracts/refs').CacheRef,
  cacheKey: string,
): MaterializationResult {
  const ref = cacheRefFactory(cacheKey);
  let status: MaterializationResult['status'];
  const resolvedSourceKind: SourceKind = 'cache';

  switch (result.status) {
    case 'hit':
      status = 'hit';
      break;
    case 'miss':
      status = 'miss';
      break;
    case 'stale':
      status = 'stale';
      break;
  }

  return {
    status,
    resolvedSourceKind,
    ref,
    diagnostics: result.diagnostics ? result.diagnostics.join('; ') : undefined,
  };
}
