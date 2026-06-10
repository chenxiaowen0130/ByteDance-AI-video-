# memory-fabric

## What this package owns

- **Branded refs:** `SnapshotRef`, `ReplayRef`, `CacheRef`, `SourceRef`
- **Source kinds:** `cache`, `snapshot`, `replay`, `source`
- **Materialization contracts:** `MaterializationRequest`, `MaterializationResult`
- **Resolution policy:** `ResolutionPolicy` with source preference ordering, stale data policy, fallback rules
- **Pure validators:** ref validation, request validation, result validation
- **Resolution helpers:** `resolveSourcePreference`, `canFallback`, `defaultSourcePreference`
- **Default policy:** `RESOLUTION_POLICY_DEFAULT`

## What this package explicitly does NOT own

- Actual cache storage or eviction
- Snapshot creation or storage
- Replay log implementation
- Source-of-truth database access
- Data payloads or serialization
- Any I/O (network, filesystem, DB)

## Dependency rules

- **MUST NOT** depend on any app, server, worker, queue, DB, video-engine, agent-core, or job-processors packages
- **MUST NOT** depend on other substrate packages
- Only dependency: `typescript` (dev), `vitest` (dev)
- Zero runtime dependencies

## Example usage

```typescript
import {
  createCacheRef,
  createSnapshotRef,
  validateMaterializationRequest,
  validateMaterializationResult,
  canFallback,
  RESOLUTION_POLICY_DEFAULT,
} from 'memory-fabric';

const req = {
  targetKey: 'user:42',
  acceptableSources: ['cache', 'source'] as const,
  consistency: 'strong' as const,
};

if (validateMaterializationRequest(req).ok) {
  // Check fallback rules
  if (canFallback(RESOLUTION_POLICY_DEFAULT, 'cache', 'source')) {
    console.log('Will fall back to source if cache misses');
  }
}
```

## Invariants

1. All ref types have three-character prefixes (`sn_`, `rp_`, `ca_`, `sr_`) + non-empty body.
2. `canFallback` returns `true` only when the policy allows fallback AND `to` appears after `from` in the preference order.
3. `defaultSourcePreference` always returns `['cache', 'snapshot', 'replay', 'source']`.
4. `validateMaterializationResult` checks that the ref type matches the resolved source kind.
5. All validators are deterministic and stateless.

## Non-goals

- Cache eviction algorithms (LRU, LFU, etc.)
- Snapshot compression or storage format
- Replay log structure
- Actual data retrieval
- TTL enforcement
