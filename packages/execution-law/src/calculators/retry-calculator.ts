import type { RetryLaw } from '../contracts/retry-law';

/**
 * Computes the delay in milliseconds before the next retry attempt.
 *
 * `attemptIndex` is 0-indexed:
 *  - attemptIndex 0 = first retry attempt (after the initial failure)
 *  - attemptIndex 1 = second retry attempt, and so on.
 *
 * Behaviour by strategy:
 *  - `none`:   always returns 0 (no retry, no delay)
 *  - `fixed`:  always returns `baseDelayMs`
 *  - `exponential`: returns `min(baseDelayMs × 2^attemptIndex, maxDelayMs)`
 *
 * This function is PURE and DETERMINISTIC — no randomness, no I/O, no jitter.
 * Jitter is NOT applied here; callers must apply it themselves if needed.
 */
export function computeRetryDelay(law: RetryLaw, attemptIndex: number): number {
  if (law.strategy === 'none') return 0;
  if (law.strategy === 'fixed') return law.baseDelayMs;

  // Exponential: baseDelayMs * 2^attemptIndex, capped at maxDelayMs
  const raw = law.baseDelayMs * Math.pow(2, attemptIndex);
  return Math.min(raw, law.maxDelayMs);
}

/**
 * Returns true if a retry should be attempted at the given `attemptIndex`.
 *
 * `attemptIndex` is 0-indexed:
 *  - attemptIndex 0 = first retry (second total attempt, after initial failure)
 *
 * Retry is allowed when `attemptIndex < maxAttempts - 1`.
 * In other words, when `maxAttempts = 1`, no retry is ever allowed.
 * When `maxAttempts = 3`, retries are allowed at attemptIndex 0 and 1
 * (the third and final attempt is at attemptIndex = maxAttempts - 1 = 2).
 */
export function canRetry(law: RetryLaw, attemptIndex: number): boolean {
  return attemptIndex < law.maxAttempts - 1;
}
