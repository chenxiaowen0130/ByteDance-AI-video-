import type { ExecutionContract } from '../contracts/execution-contract';

/**
 * Checks whether the execution contract is replay-safe.
 *
 * An execution is replay-safe when:
 *  1. The contract has a replayToken, OR
 *  2. The retry law has maxAttempts === 1 (no retry means no replay risk).
 *
 * When replay-safe, the system knows that re-executing this operation
 * with the same idempotency key will not produce duplicate side-effects.
 */
export function isReplaySafe(contract: ExecutionContract): boolean {
  if (contract.replayToken !== undefined) return true;
  if (contract.retryLaw.maxAttempts === 1) return true;
  return false;
}
