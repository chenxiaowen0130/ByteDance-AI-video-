/**
 * RetryLaw — immutable contract describing how a failing operation
 * should be retried.
 *
 * All fields are REQUIRED. The validator enforces:
 *  - maxAttempts >= 1
 *  - baseDelayMs >= 0
 *  - maxDelayMs >= baseDelayMs
 *  - strategy 'none' must have maxAttempts === 1
 */
export interface RetryLaw {
  /** Retry strategy. */
  readonly strategy: 'none' | 'fixed' | 'exponential';

  /** Base delay in milliseconds before the first retry. */
  readonly baseDelayMs: number;

  /** Maximum delay in milliseconds (caps exponential growth). */
  readonly maxDelayMs: number;

  /** Maximum number of execution attempts (1 = no retry). */
  readonly maxAttempts: number;

  /**
   * Jitter mode applied to the delay:
   *  - 'none':   no jitter (deterministic)
   *  - 'full':   random delay in [0, computedDelay]
   *  - 'equal':  random delay in [computedDelay/2, computedDelay]
   *
   * NOTE: This package does NOT apply jitter (it would require randomness).
   * The field is declared here so callers can describe intent. Validators
   * treat all modes as acceptable.
   */
  readonly jitterMode: 'none' | 'full' | 'equal';

  /**
   * Optional deterministic seed for reproducible jitter sequences.
   * Only meaningful when jitterMode is not 'none'. Ignored by validators.
   */
  readonly seed?: number;
}

/**
 * Default retry law: no retry, no delay.
 */
export const RETRY_LAW_NONE: RetryLaw = {
  strategy: 'none',
  baseDelayMs: 0,
  maxDelayMs: 0,
  maxAttempts: 1,
  jitterMode: 'none',
};

/**
 * Sensible default for LLM calls: exponential backoff,
 * 3 attempts total, 1s base, 16s cap, no jitter.
 */
export const RETRY_LAW_DEFAULT: RetryLaw = {
  strategy: 'exponential',
  baseDelayMs: 1000,
  maxDelayMs: 16_000,
  maxAttempts: 3,
  jitterMode: 'none',
};
