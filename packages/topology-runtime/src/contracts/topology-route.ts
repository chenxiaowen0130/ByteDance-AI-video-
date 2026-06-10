import type { ExecutionDomain } from './execution-domain';
import type { ShardKey } from './execution-domain';

/**
 * The kind of topology route.
 *
 *  - `direct`:       point-to-point, source → target
 *  - `fanout`:       one source → all targets in domain
 *  - `broadcast`:    one source → all registered targets everywhere
 *  - `partitioned`:  route determined by shard key
 */
export const ROUTE_KINDS = ['direct', 'fanout', 'broadcast', 'partitioned'] as const;
export type RouteKind = (typeof ROUTE_KINDS)[number];

/**
 * TopologyRoute — describes a routing path between execution domains.
 */
export interface TopologyRoute {
  /** Source execution domain. */
  readonly sourceDomain: ExecutionDomain;

  /** Target execution domain. */
  readonly targetDomain: ExecutionDomain;

  /** Shard key for partitioned routing. Required when kind is 'partitioned'. */
  readonly shardKey?: ShardKey;

  /** The kind of route. */
  readonly kind: RouteKind;

  /**
   * Optional constraints that must be satisfied for this route to be used.
   * Examples: latencyMaxMs, minBandwidthMbps, requiredCapabilities.
   */
  readonly constraints?: Record<string, unknown>;
}
