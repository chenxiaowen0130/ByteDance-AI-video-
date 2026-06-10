export type { ExecutionDomain, ShardKey } from './contracts/execution-domain';
export type { PlacementIntent } from './contracts/placement-intent';
export type { TopologyRoute, RouteKind } from './contracts/topology-route';
export { ROUTE_KINDS } from './contracts/topology-route';
export type { ResourceAffinity, ResourceKind, AffinityStrength } from './contracts/resource-affinity';
export { RESOURCE_KINDS, AFFINITY_STRENGTHS } from './contracts/resource-affinity';

export type { ValidationResult } from './validators/validation-result';
export { ok, fail } from './validators/validation-result';

export { createExecutionDomain, createShardKey, isExecutionDomain, isShardKey } from './validators/execution-domain';
export { validatePlacementIntent } from './validators/placement-intent';
export { validateResourceAffinity } from './validators/resource-affinity';
export { validateTopologyRoute, isRouteWithinDomain, isPartitionedRoute } from './validators/topology-route';
