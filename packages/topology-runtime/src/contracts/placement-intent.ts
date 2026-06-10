import type { ExecutionDomain } from './execution-domain';

/**
 * PlacementIntent — describes where an operation should execute.
 *
 * This is a pure intent contract. No actual placement or scheduling
 * is performed here.
 */
export interface PlacementIntent {
  /** Target execution domain. */
  readonly targetDomain: ExecutionDomain;

  /** Optional resource affinity constraints. */
  readonly resourceAffinity?: import('./resource-affinity').ResourceAffinity;

  /**
   * Optional locality preference.
   * When set, the scheduler SHOULD prefer nodes in this region/zone.
   */
  readonly localityPreference?: string;

  /**
   * Optional anti-affinity tag.
   * When set, the scheduler MUST NOT place this operation on a node
   * already running another operation with the same tag.
   */
  readonly isolationTag?: string;

  /**
   * Optional placement priority.
   * Higher values indicate higher priority for resource allocation.
   */
  readonly priority?: number;
}
