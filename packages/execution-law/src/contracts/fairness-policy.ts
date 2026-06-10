/**
 * FairnessPolicy — immutable contract describing scheduling fairness
 * for an operation.
 *
 * This is a pure contract — no scheduling logic is implemented here.
 * The policy is validated and attached to ExecutionContracts so that
 * downstream schedulers can enforce it.
 */
export interface FairnessPolicy {
  /**
   * Priority class for this operation.
   * 'critical' — must execute before 'high', 'normal', 'low'.
   */
  readonly priorityClass: 'critical' | 'high' | 'normal' | 'low';

  /**
   * Optional tenant-scoped fairness key.
   * When set, the scheduler SHOULD ensure that no single tenant
   * starves others of the same priority class.
   */
  readonly tenantFairnessKey?: string;

  /**
   * Maximum time in milliseconds this operation can wait before
   * it MUST be promoted to the next priority tier (aging).
   * 0 or undefined means no starvation protection.
   */
  readonly starvationLimitMs?: number;

  /**
   * Optional aging rule identifier — describes the strategy for
   * promoting starved operations (e.g. 'linear-boost', 'skip-to-front').
   * Validated as a non-empty string when present.
   */
  readonly agingRule?: string;
}
