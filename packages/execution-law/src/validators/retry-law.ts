import type { RetryLaw } from '../contracts/retry-law';
import { fail, ok, type ValidationResult } from './validation-result';

/**
 * Validates a RetryLaw contract.
 *
 * Rules:
 *  - baseDelayMs >= 0
 *  - maxDelayMs >= baseDelayMs
 *  - maxAttempts >= 1
 *  - strategy 'none' requires maxAttempts === 1 (no retry)
 *  - strategy 'none' requires baseDelayMs === 0 and maxDelayMs === 0
 *  - jitterMode must be one of 'none' | 'full' | 'equal'
 *  - seed must be an integer when present
 */
export function validateRetryLaw(law: RetryLaw): ValidationResult {
  const errors: string[] = [];

  // Validate strategy
  const validStrategies = ['none', 'fixed', 'exponential'] as const;
  if (!validStrategies.includes(law.strategy as (typeof validStrategies)[number])) {
    errors.push(`Invalid strategy "${String(law.strategy)}". Must be one of: none, fixed, exponential`);
  }

  // Validate baseDelayMs
  if (typeof law.baseDelayMs !== 'number' || law.baseDelayMs < 0 || !Number.isFinite(law.baseDelayMs)) {
    errors.push('baseDelayMs must be a finite non-negative number');
  }

  // Validate maxDelayMs
  if (typeof law.maxDelayMs !== 'number' || law.maxDelayMs < 0 || !Number.isFinite(law.maxDelayMs)) {
    errors.push('maxDelayMs must be a finite non-negative number');
  }

  // maxDelayMs must be >= baseDelayMs
  if (
    typeof law.baseDelayMs === 'number' && Number.isFinite(law.baseDelayMs) &&
    typeof law.maxDelayMs === 'number' && Number.isFinite(law.maxDelayMs) &&
    law.maxDelayMs < law.baseDelayMs
  ) {
    errors.push('maxDelayMs must be >= baseDelayMs');
  }

  // Validate maxAttempts
  if (typeof law.maxAttempts !== 'number' || !Number.isInteger(law.maxAttempts) || law.maxAttempts < 1) {
    errors.push('maxAttempts must be an integer >= 1');
  }

  // Strategy 'none' constraints
  if (law.strategy === 'none') {
    if (typeof law.maxAttempts === 'number' && law.maxAttempts !== 1) {
      errors.push('maxAttempts must be 1 when strategy is "none"');
    }
    if (typeof law.baseDelayMs === 'number' && law.baseDelayMs !== 0) {
      errors.push('baseDelayMs must be 0 when strategy is "none"');
    }
    if (typeof law.maxDelayMs === 'number' && law.maxDelayMs !== 0) {
      errors.push('maxDelayMs must be 0 when strategy is "none"');
    }
  }

  // Validate jitterMode
  const validJitterModes = ['none', 'full', 'equal'] as const;
  if (!validJitterModes.includes(law.jitterMode as (typeof validJitterModes)[number])) {
    errors.push(`Invalid jitterMode "${String(law.jitterMode)}". Must be one of: none, full, equal`);
  }

  // Validate seed (optional, but must be integer if present)
  if (law.seed !== undefined && (typeof law.seed !== 'number' || !Number.isInteger(law.seed))) {
    errors.push('seed must be an integer when present');
  }

  return errors.length === 0 ? ok() : fail(errors);
}
