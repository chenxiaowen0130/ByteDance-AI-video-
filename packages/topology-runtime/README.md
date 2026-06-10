# topology-runtime

## What this package owns

- **Branded types:** `ExecutionDomain`, `ShardKey`
- **Placement contracts:** `PlacementIntent`, `ResourceAffinity`
- **Routing contracts:** `TopologyRoute` with `direct`, `fanout`, `broadcast`, `partitioned` kinds
- **Pure validators:** domain validation, placement intent validation, route validation, shard key validation
- **Route helpers:** `isRouteWithinDomain`, `isPartitionedRoute`

## What this package explicitly does NOT own

- Job scheduling or resource allocation
- Network or cluster discovery
- Cloud provider integration
- Load balancing
- Actual message routing
- Any I/O (network, filesystem, DB)

## Dependency rules

- **MUST NOT** depend on any app, server, worker, queue, DB, video-engine, agent-core, or job-processors packages
- **MUST NOT** depend on other substrate packages (`execution-law`, `runtime-schema`, etc.)
- Only dependency: `typescript` (dev), `vitest` (dev)
- Zero runtime dependencies

## Example usage

```typescript
import {
  createExecutionDomain,
  createShardKey,
  validatePlacementIntent,
  validateTopologyRoute,
  isPartitionedRoute,
} from 'topology-runtime';

const domain = createExecutionDomain('gpu-workers-us-east');
const shard = createShardKey('tenant-42');

const route = {
  sourceDomain: domain,
  targetDomain: domain,
  kind: 'partitioned' as const,
  shardKey: shard,
};

if (validateTopologyRoute(route).ok) {
  console.log('Valid route:', isPartitionedRoute(route)); // true
}
```

## Invariants

1. `ExecutionDomain` always has prefix `ed_` + non-empty body.
2. `ShardKey` always has prefix `sk_` + non-empty body.
3. `isPartitionedRoute` returns `true` exactly when `route.kind === 'partitioned'`.
4. `isRouteWithinDomain` returns `true` when source AND target match the given domain.
5. All validators are deterministic and stateless.

## Non-goals

- Actual scheduling/placement algorithms
- Resource negotiation
- Cluster topology discovery
- Network path computation
