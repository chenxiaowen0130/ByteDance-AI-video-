import type { IdempotencyKey } from '../contracts/keys';
import { fail, ok, type ValidationResult } from './validation-result';
import { isIdempotencyKey } from './causal-order';

/**
 * Validates that a value is a well-formed IdempotencyKey.
 * Returns { ok: true } if valid, { ok: false, errors } otherwise.
 */
export function validateIdempotencyKey(value: unknown): ValidationResult {
  if (!isIdempotencyKey(value)) {
    return fail(['IdempotencyKey must be a non-empty string with "ik_" prefix']);
  }
  return ok();
}

/**
 * Checks whether two idempotency keys are logically equivalent.
 * Two keys are equivalent if they are byte-for-byte identical.
 */
export function areIdempotencyKeysEqual(a: IdempotencyKey, b: IdempotencyKey): boolean {
  return a === b;
}

/**
 * Derives a deterministic IdempotencyKey from a scope and identity.
 *
 * The scope groups related operations (e.g. 'render', 'script-gen').
 * The identity identifies the specific logical operation (e.g. 'job-42').
 *
 * The resulting key is `ik_<scope>/<identity>`.
 *
 * Both scope and identity must be non-empty strings containing only
 * alphanumeric characters, hyphens, and underscores. Throws otherwise.
 */
export function deriveIdempotencyKey(scope: string, identity: string): IdempotencyKey {
  const safe = /^[a-zA-Z0-9_-]+$/;
  if (typeof scope !== 'string' || scope.length === 0 || !safe.test(scope)) {
    throw new Error(`IdempotencyKey scope must be a non-empty alphanumeric string, got: "${scope}"`);
  }
  if (typeof identity !== 'string' || identity.length === 0 || !safe.test(identity)) {
    throw new Error(`IdempotencyKey identity must be a non-empty alphanumeric string, got: "${identity}"`);
  }
  return `ik_${scope}/${identity}` as IdempotencyKey;
}

/**
 * Normalizes a raw string into a clean candidate for an IdempotencyKey value.
 *
 * Trims whitespace, lowercases, and replaces runs of whitespace/special chars
 * with a single hyphen. The result is suitable for passing to createIdempotencyKey.
 *
 * Returns an empty string if the input produces no meaningful characters.
 */
export function normalizeIdempotencyKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
