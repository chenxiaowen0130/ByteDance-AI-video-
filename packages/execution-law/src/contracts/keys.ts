/**
 * execution-law — Immutable execution control contracts.
 *
 * This package defines the foundational types, branded keys, and pure validators
 * for execution safety: causal ordering, idempotency, replay safety, retry
 * policies, and fairness.
 *
 * NO runtime I/O. NO scheduling. NO wall-clock timers. NO randomness.
 * Everything here is deterministic and pure.
 */

// ── Branded Keys ─────────────────────────────────────────────

/**
 * CausalKey — a deterministic, non-empty branded string that identifies
 * a stable position in a causal chain.
 *
 * Format: `ck_<non-empty-string>`
 *
 * Two CausalKeys can be compared for monotonic ordering via
 * `isCausalOrderMonotonic()`.
 */
declare const CausalKeyBrand: unique symbol;
export type CausalKey = string & { [CausalKeyBrand]: true };

/**
 * ReplayToken — a deterministic, non-empty branded string that identifies
 * a single replay-safe execution attempt. Replay tokens must be identical
 * for the same logical operation executed at different wall-clock times.
 *
 * Format: `rt_<non-empty-string>`
 */
declare const ReplayTokenBrand: unique symbol;
export type ReplayToken = string & { [ReplayTokenBrand]: true };

/**
 * IdempotencyKey — a deterministic, non-empty branded string that uniquely
 * identifies a logical operation. Two operations with the same idempotency key
 * MUST produce the same side-effect exactly once.
 *
 * Format: `ik_<non-empty-string>`
 */
declare const IdempotencyKeyBrand: unique symbol;
export type IdempotencyKey = string & { [IdempotencyKeyBrand]: true };
