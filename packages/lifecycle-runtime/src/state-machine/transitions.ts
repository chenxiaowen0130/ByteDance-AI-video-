import type { LifecycleState } from '../contracts/lifecycle-state';

/**
 * Allowed lifecycle state transitions.
 *
 *  - initialized → running
 *  - running     → freezing | failed | completed
 *  - freezing    → frozen | failed
 *  - frozen      → thawing
 *  - thawing     → running | failed
 *  - recovering  → running | failed | terminated
 *  - failed      → recovering | terminated
 *  - completed   → (terminal — no transitions out)
 *  - terminated  → (terminal — no transitions out)
 */
const ALLOWED_TRANSITIONS: ReadonlyMap<LifecycleState, readonly LifecycleState[]> = new Map([
  ['initialized', ['running']],
  ['running',     ['freezing', 'failed', 'completed']],
  ['freezing',    ['frozen', 'failed']],
  ['frozen',      ['thawing']],
  ['thawing',     ['running', 'failed']],
  ['recovering',  ['running', 'failed', 'terminated']],
  ['failed',      ['recovering', 'terminated']],
  ['completed',   []],
  ['terminated',  []],
]);

/**
 * Checks whether a transition from `from` to `to` is valid.
 * Returns false for any invalid state values.
 */
export function canTransition(from: LifecycleState, to: LifecycleState): boolean {
  const allowed = ALLOWED_TRANSITIONS.get(from);
  if (!allowed) return false;
  return allowed.includes(to);
}
