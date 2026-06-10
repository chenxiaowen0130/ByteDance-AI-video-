import type { LifecycleState } from '../contracts/lifecycle-state';
import { LIFECYCLE_STATES } from '../contracts/lifecycle-state';

export function isLifecycleState(value: unknown): value is LifecycleState {
  return typeof value === 'string' && LIFECYCLE_STATES.includes(value as LifecycleState);
}

/**
 * Terminal states: the component cannot transition out of these.
 */
const TERMINAL_STATES: readonly LifecycleState[] = ['completed', 'terminated'];

export function isTerminalState(state: LifecycleState): boolean {
  return TERMINAL_STATES.includes(state);
}

/** States where the component is actively doing work. */
const ACTIVE_STATES: readonly LifecycleState[] = ['running', 'freezing', 'thawing', 'recovering'];

/**
 * Returns true if the component is in an active (non-idle, non-terminal) state.
 */
export function isActiveLifecycleState(state: LifecycleState): boolean {
  return ACTIVE_STATES.includes(state);
}

/** States from which recovery is possible. */
const RECOVERABLE_STATES: readonly LifecycleState[] = ['failed'];

/**
 * Returns true if the component can be recovered from this state.
 */
export function isRecoverableLifecycleState(state: LifecycleState): boolean {
  return RECOVERABLE_STATES.includes(state);
}

/**
 * Broad classification of a lifecycle state.
 */
export type LifecycleStateCategory = 'active' | 'idle' | 'terminal' | 'recoverable';

/**
 * Classifies a lifecycle state into one of four categories:
 *  - 'active':       running, freezing, thawing, recovering
 *  - 'idle':         initialized, frozen
 *  - 'terminal':     completed, terminated
 *  - 'recoverable':  failed (also covered by isRecoverableLifecycleState)
 */
export function classifyLifecycleState(state: LifecycleState): LifecycleStateCategory {
  if (isActiveLifecycleState(state)) return 'active';
  if (isTerminalState(state)) return 'terminal';
  if (isRecoverableLifecycleState(state)) return 'recoverable';
  return 'idle';
}
