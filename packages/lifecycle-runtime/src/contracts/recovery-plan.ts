import type { LifecycleState } from './lifecycle-state';

/**
 * Recovery strategies for a failed component.
 */
export const RECOVERY_STRATEGIES = ['restart', 'resume-from-checkpoint', 'replay', 'manual'] as const;
export type RecoveryStrategy = (typeof RECOVERY_STRATEGIES)[number];

/**
 * RecoveryPlan — describes how to recover a failed component.
 */
export interface RecoveryPlan {
  /** Identifier of the failed component. */
  readonly targetId: string;

  /** The failure lifecycle state (typically 'failed'). */
  readonly failureState: LifecycleState;

  /**
   * Optional checkpoint ID to recover from.
   * Required when strategy is 'resume-from-checkpoint' or 'replay'.
   */
  readonly checkpointId?: string;

  /** The recovery strategy to apply. */
  readonly strategy: RecoveryStrategy;

  /**
   * Whether data loss is acceptable during recovery.
   * When true, the system may discard in-flight data.
   * When false (default), all in-flight data must be preserved.
   */
  readonly allowDataLoss: boolean;
}
