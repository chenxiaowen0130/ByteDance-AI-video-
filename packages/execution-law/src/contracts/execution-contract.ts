import type { CausalKey } from './keys';
import type { RetryLaw } from './retry-law';

/**
 * ExecutionContract — immutable contract that describes the safety
 * and retry parameters for a single logical operation.
 *
 * All execution in the system SHOULD be described by an ExecutionContract
 * so that validators can statically check replay safety, idempotency,
 * and causal ordering before execution begins.
 */
export interface ExecutionContract {
  /** Stable causal identity for this operation. */
  readonly causalKey: CausalKey;

  /** Stable idempotency identity — same logical op, same key. */
  readonly idempotencyKey: import('./keys').IdempotencyKey;

  /**
   * Optional replay token. When present, the system knows this execution
   * is a replay of a previous attempt and SHOULD use the same side-effect
   * outputs rather than recomputing.
   */
  readonly replayToken?: import('./keys').ReplayToken;

  /**
   * Maximum number of execution attempts.
   * This is ALSO constrained by the retryLaw.maxAttempts — the two
   * must be consistent (validated by validateExecutionContract).
   */
  readonly maxAttempts: number;

  /** The retry law governing how failures are retried. */
  readonly retryLaw: RetryLaw;

  /** Optional fairness policy for scheduling priority. */
  readonly fairnessPolicy?: import('./fairness-policy').FairnessPolicy;
}
