/**
 * The kind of resource an operation can request affinity for.
 */
export const RESOURCE_KINDS = ['cpu', 'gpu', 'memory', 'disk', 'network'] as const;
export type ResourceKind = (typeof RESOURCE_KINDS)[number];

/**
 * Affinity strength.
 *  - `preferred`: scheduler SHOULD try to satisfy, but may ignore.
 *  - `required`:  scheduler MUST satisfy or refuse placement.
 */
export const AFFINITY_STRENGTHS = ['preferred', 'required'] as const;
export type AffinityStrength = (typeof AFFINITY_STRENGTHS)[number];

/**
 * ResourceAffinity — describes hardware or capability requirements
 * for an execution placement.
 */
export interface ResourceAffinity {
  /** The kind of resource. */
  readonly resourceKind: ResourceKind;

  /** How strongly this affinity must be satisfied. */
  readonly strength: AffinityStrength;

  /**
   * Optional tags describing required capabilities.
   * Examples: ['nvidia-a100', 'ssd', 'high-memory']
   */
  readonly tags?: readonly string[];
}
