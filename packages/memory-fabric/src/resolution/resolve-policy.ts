import type { ResolutionPolicy } from '../contracts/resolution-policy';
import type { SourceKind } from '../contracts/refs';
import { SOURCE_KINDS } from '../contracts/refs';

/**
 * Returns the ordered list of source kinds from the resolution policy.
 * Always returns a copy to prevent mutation.
 */
export function resolveSourcePreference(policy: ResolutionPolicy): readonly SourceKind[] {
  return [...policy.sourcePreference];
}

/**
 * Checks whether fallback from `from` to `to` is allowed by the policy.
 *
 * Fallback is allowed when:
 *  1. The policy permits fallback (`allowFallback` is true), AND
 *  2. `to` appears AFTER `from` in the source preference order.
 *
 * If `from` equals `to`, this is a retry on the same source (not fallback) —
 * returns false.
 */
export function canFallback(policy: ResolutionPolicy, from: SourceKind, to: SourceKind): boolean {
  if (!policy.allowFallback) return false;
  if (from === to) return false;

  const fromIdx = policy.sourcePreference.indexOf(from);
  const toIdx = policy.sourcePreference.indexOf(to);

  if (fromIdx === -1 || toIdx === -1) return false;

  return toIdx > fromIdx;
}

/**
 * Returns the default source preference ordering.
 * Always: cache → snapshot → replay → source
 */
export function defaultSourcePreference(): readonly SourceKind[] {
  return [...SOURCE_KINDS];
}
