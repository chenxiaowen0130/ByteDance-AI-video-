import type { TopologyRoute } from '../contracts/topology-route';
import { ROUTE_KINDS } from '../contracts/topology-route';
import { fail, ok, type ValidationResult } from './validation-result';
import { isExecutionDomain, isShardKey } from './execution-domain';
import type { ExecutionDomain } from '../contracts/execution-domain';

export function validateTopologyRoute(route: TopologyRoute): ValidationResult {
  const errors: string[] = [];

  if (!isExecutionDomain(route.sourceDomain)) {
    errors.push('sourceDomain must be a valid ExecutionDomain (non-empty with "ed_" prefix)');
  }

  if (!isExecutionDomain(route.targetDomain)) {
    errors.push('targetDomain must be a valid ExecutionDomain (non-empty with "ed_" prefix)');
  }

  if (!ROUTE_KINDS.includes(route.kind as typeof ROUTE_KINDS[number])) {
    errors.push(`kind "${String(route.kind)}" must be one of: ${ROUTE_KINDS.join(', ')}`);
  }

  if (route.kind === 'partitioned') {
    if (!route.shardKey) {
      errors.push('shardKey is required when kind is "partitioned"');
    } else if (!isShardKey(route.shardKey)) {
      errors.push('shardKey must be a valid ShardKey (non-empty with "sk_" prefix)');
    }
  }

  return errors.length === 0 ? ok() : fail(errors);
}

export function isRouteWithinDomain(route: TopologyRoute, domain: ExecutionDomain): boolean {
  if (!isExecutionDomain(domain)) return false;
  return route.sourceDomain === domain && route.targetDomain === domain;
}

export function isPartitionedRoute(route: TopologyRoute): boolean {
  return route.kind === 'partitioned';
}
