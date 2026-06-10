import type { RecoveryPlan } from '../contracts/recovery-plan';
import { RECOVERY_STRATEGIES } from '../contracts/recovery-plan';
import { fail, ok, type ValidationResult } from './validation-result';
import { isLifecycleState } from './lifecycle-state';

export function validateRecoveryPlan(plan: RecoveryPlan): ValidationResult {
  const errors: string[] = [];

  if (typeof plan.targetId !== 'string' || plan.targetId.length === 0) {
    errors.push('targetId must be a non-empty string');
  }

  if (!isLifecycleState(plan.failureState)) {
    errors.push(`failureState "${String(plan.failureState)}" is not a valid LifecycleState`);
  }

  if (!RECOVERY_STRATEGIES.includes(plan.strategy as typeof RECOVERY_STRATEGIES[number])) {
    errors.push(`strategy "${String(plan.strategy)}" must be one of: ${RECOVERY_STRATEGIES.join(', ')}`);
  }

  if (plan.strategy === 'resume-from-checkpoint' || plan.strategy === 'replay') {
    if (!plan.checkpointId || typeof plan.checkpointId !== 'string' || plan.checkpointId.length === 0) {
      errors.push(`checkpointId is required when strategy is "${plan.strategy}"`);
    }
  }

  if (typeof plan.allowDataLoss !== 'boolean') {
    errors.push('allowDataLoss must be a boolean');
  }

  return errors.length === 0 ? ok() : fail(errors);
}

/**
 * Returns true if the recovery plan requires a checkpoint.
 * True for: 'resume-from-checkpoint' and 'replay'.
 * False for: 'restart' and 'manual'.
 */
export function requiresCheckpointForRecovery(plan: RecoveryPlan): boolean {
  return plan.strategy === 'resume-from-checkpoint' || plan.strategy === 'replay';
}
