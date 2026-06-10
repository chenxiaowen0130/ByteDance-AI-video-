// ── Branded Keys ──────────────────────────────────────────────
export type { CausalKey, ReplayToken, IdempotencyKey } from './contracts/keys';

// ── Contracts ────────────────────────────────────────────────
export type { RetryLaw } from './contracts/retry-law';
export { RETRY_LAW_NONE, RETRY_LAW_DEFAULT } from './contracts/retry-law';
export type { ExecutionContract } from './contracts/execution-contract';
export type { FairnessPolicy } from './contracts/fairness-policy';

// ── Validation Result ────────────────────────────────────────
export type { ValidationResult } from './validators/validation-result';
export { ok, fail } from './validators/validation-result';

// ── Key factories ────────────────────────────────────────────
export {
  createCausalKey,
  createReplayToken,
  createIdempotencyKey,
  isCausalKey,
  isReplayToken,
  isIdempotencyKey,
  isCausalOrderMonotonic,
} from './validators/causal-order';

// ── Validators ───────────────────────────────────────────────
export { validateIdempotencyKey, areIdempotencyKeysEqual, deriveIdempotencyKey, normalizeIdempotencyKey } from './validators/idempotency';
export { validateRetryLaw } from './validators/retry-law';
export { validateExecutionContract } from './validators/execution-contract';
export { isReplaySafe } from './validators/replay-safety';

// ── Calculators (pure, deterministic) ────────────────────────
export { computeRetryDelay, canRetry } from './calculators/retry-calculator';
