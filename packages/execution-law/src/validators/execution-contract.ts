import type { ExecutionContract } from '../contracts/execution-contract';
import { fail, ok, type ValidationResult } from './validation-result';
import { isCausalKey } from './causal-order';
import { validateIdempotencyKey } from './idempotency';
import { validateRetryLaw } from './retry-law';
import { isReplayToken } from './causal-order';

/**
 * Validates a complete ExecutionContract.
 *
 * Rules:
 *  - causalKey must be a valid CausalKey
 *  - idempotencyKey must be a valid IdempotencyKey
 *  - replayToken, if present, must be a valid ReplayToken
 *  - maxAttempts must be >= 1
 *  - maxAttempts must equal retryLaw.maxAttempts (consistency)
 *  - retryLaw must be valid (delegates to validateRetryLaw)
 *  - fairnessPolicy, if present, must have a valid priorityClass
 */
export function validateExecutionContract(contract: ExecutionContract): ValidationResult {
  const errors: string[] = [];

  // Validate causalKey
  if (!isCausalKey(contract.causalKey)) {
    errors.push('causalKey must be a valid CausalKey (non-empty with "ck_" prefix)');
  }

  // Validate idempotencyKey
  const ikResult = validateIdempotencyKey(contract.idempotencyKey);
  if (!ikResult.ok) {
    errors.push(...ikResult.errors);
  }

  // Validate replayToken (optional)
  if (contract.replayToken !== undefined) {
    if (!isReplayToken(contract.replayToken)) {
      errors.push('replayToken must be a valid ReplayToken (non-empty with "rt_" prefix)');
    }
  }

  // Validate maxAttempts
  if (typeof contract.maxAttempts !== 'number' || !Number.isInteger(contract.maxAttempts) || contract.maxAttempts < 1) {
    errors.push('maxAttempts must be an integer >= 1');
  }

  // Validate retryLaw
  const rlResult = validateRetryLaw(contract.retryLaw);
  if (!rlResult.ok) {
    errors.push(...rlResult.errors);
  }

  // Consistency: contract.maxAttempts must match retryLaw.maxAttempts
  if (
    typeof contract.maxAttempts === 'number' && Number.isInteger(contract.maxAttempts) &&
    typeof contract.retryLaw.maxAttempts === 'number' && Number.isInteger(contract.retryLaw.maxAttempts) &&
    contract.maxAttempts !== contract.retryLaw.maxAttempts
  ) {
    errors.push(
      `contract.maxAttempts (${contract.maxAttempts}) must equal retryLaw.maxAttempts (${contract.retryLaw.maxAttempts})`,
    );
  }

  // Validate fairnessPolicy (optional)
  if (contract.fairnessPolicy !== undefined) {
    const validPriorities = ['critical', 'high', 'normal', 'low'] as const;
    if (!validPriorities.includes(contract.fairnessPolicy.priorityClass as (typeof validPriorities)[number])) {
      errors.push(
        `fairnessPolicy.priorityClass "${String(contract.fairnessPolicy.priorityClass)}" is invalid. Must be one of: critical, high, normal, low`,
      );
    }
    if (
      contract.fairnessPolicy.starvationLimitMs !== undefined &&
      (typeof contract.fairnessPolicy.starvationLimitMs !== 'number' || contract.fairnessPolicy.starvationLimitMs < 0)
    ) {
      errors.push('fairnessPolicy.starvationLimitMs must be a non-negative number');
    }
    if (
      contract.fairnessPolicy.agingRule !== undefined &&
      (typeof contract.fairnessPolicy.agingRule !== 'string' || contract.fairnessPolicy.agingRule.length === 0)
    ) {
      errors.push('fairnessPolicy.agingRule must be a non-empty string when present');
    }
  }

  return errors.length === 0 ? ok() : fail(errors);
}
