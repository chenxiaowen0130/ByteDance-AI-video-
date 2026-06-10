import type { CausalKey, ReplayToken, IdempotencyKey } from '../contracts/keys';
// ── Prefix constants ─────────────────────────────────────────

const CAUSAL_KEY_PREFIX = 'ck_';
const REPLAY_TOKEN_PREFIX = 'rt_';
const IDEMPOTENCY_KEY_PREFIX = 'ik_';

// ── Factory functions (throw on invalid input) ───────────────

/**
 * Creates a CausalKey from a non-empty string value.
 * Throws if the value is empty.
 */
export function createCausalKey(value: string): CausalKey {
  if (!isNonEmptyString(value)) {
    throw new Error('CausalKey value must be a non-empty string');
  }
  return `${CAUSAL_KEY_PREFIX}${value}` as CausalKey;
}

/**
 * Creates a ReplayToken from a non-empty string value.
 * Throws if the value is empty.
 */
export function createReplayToken(value: string): ReplayToken {
  if (!isNonEmptyString(value)) {
    throw new Error('ReplayToken value must be a non-empty string');
  }
  return `${REPLAY_TOKEN_PREFIX}${value}` as ReplayToken;
}

/**
 * Creates an IdempotencyKey from a non-empty string value.
 * Throws if the value is empty.
 */
export function createIdempotencyKey(value: string): IdempotencyKey {
  if (!isNonEmptyString(value)) {
    throw new Error('IdempotencyKey value must be a non-empty string');
  }
  return `${IDEMPOTENCY_KEY_PREFIX}${value}` as IdempotencyKey;
}

// ── Type guards ──────────────────────────────────────────────

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

/**
 * Returns true if the value is a CausalKey (has the correct prefix and a non-empty body).
 */
export function isCausalKey(value: unknown): value is CausalKey {
  return typeof value === 'string' && value.startsWith(CAUSAL_KEY_PREFIX) && value.length > CAUSAL_KEY_PREFIX.length;
}

/**
 * Returns true if the value is a ReplayToken (has the correct prefix and a non-empty body).
 */
export function isReplayToken(value: unknown): value is ReplayToken {
  return typeof value === 'string' && value.startsWith(REPLAY_TOKEN_PREFIX) && value.length > REPLAY_TOKEN_PREFIX.length;
}

/**
 * Returns true if the value is an IdempotencyKey (has the correct prefix and a non-empty body).
 */
export function isIdempotencyKey(value: unknown): value is IdempotencyKey {
  return typeof value === 'string' && value.startsWith(IDEMPOTENCY_KEY_PREFIX) && value.length > IDEMPOTENCY_KEY_PREFIX.length;
}

// ── Causal monotonicity ──────────────────────────────────────

/**
 * Extracts the raw value portion from a branded key.
 * Returns empty string if the prefix doesn't match.
 */
function extractBody(key: string, prefix: string): string {
  if (!key.startsWith(prefix)) return '';
  return key.slice(prefix.length);
}

/**
 * Checks whether `next` is causally AFTER `previous`.
 *
 * Comparison is lexicographic on the value body (the portion after
 * the `ck_` prefix). Callers SHOULD construct CausalKeys with an
 * embedded monotonic counter (e.g. `ck_0001`, `ck_0002`) so that
 * lexicographic ordering matches causal ordering.
 *
 * Returns false if either key is not a valid CausalKey.
 */
export function isCausalOrderMonotonic(previous: CausalKey, next: CausalKey): boolean {
  const prevBody = extractBody(previous, CAUSAL_KEY_PREFIX);
  const nextBody = extractBody(next, CAUSAL_KEY_PREFIX);
  if (prevBody === '' || nextBody === '') return false;
  return nextBody > prevBody;
}
