/**
 * ShutdownState — the overall state of a shutdown sequence.
 *
 *  - `idle`:      not started
 *  - `draining`:  executing steps (in progress)
 *  - `completed`: all required steps succeeded
 *  - `failed`:    a required step failed, or an optional step failed
 *                 when continueOnOptionalFailure is false
 */
export type ShutdownState = 'idle' | 'draining' | 'completed' | 'failed';

/**
 * ShutdownStepState — the outcome of executing a single step.
 */
export type ShutdownStepState = 'pending' | 'running' | 'completed' | 'failed' | 'skipped';

/**
 * ShutdownStepResult — records the outcome of one shutdown step execution.
 */
export interface ShutdownStepResult {
  readonly stepId: string;
  readonly state: ShutdownStepState;
  readonly diagnostics?: readonly string[];
}

/**
 * ShutdownTrace — immutable log of a shutdown sequence.
 *
 * Each call to `recordShutdownStepResult` produces a NEW trace.
 * The original trace is never mutated.
 */
export interface ShutdownTrace {
  readonly state: ShutdownState;
  readonly results: readonly ShutdownStepResult[];
}
