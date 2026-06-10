import type { SourceKind } from '../contracts/refs';

/**
 * ResolutionState — the overall state of a materialization resolution.
 *
 *  - `pending`:     not yet started
 *  - `resolving`:   actively trying sources
 *  - `resolved`:    a source returned a satisfactory result
 *  - `exhausted`:   all sources tried, none produced a hit
 *  - `failed`:      a source failed and fallback is not allowed
 */
export type ResolutionState = 'pending' | 'resolving' | 'resolved' | 'exhausted' | 'failed';

/**
 * ResolutionAttemptStatus — the outcome of trying a single source.
 */
export type ResolutionAttemptStatus = 'pending' | 'hit' | 'miss' | 'stale' | 'failed' | 'skipped';

/**
 * ResolutionAttempt — records the outcome of trying one source.
 */
export interface ResolutionAttempt {
  readonly source: SourceKind;
  readonly status: ResolutionAttemptStatus;
  readonly diagnostics?: readonly string[];
}

/**
 * ResolutionTrace — immutable log of a materialization resolution.
 *
 * Each call to `recordResolutionAttempt` produces a NEW trace.
 * The original trace is never mutated.
 */
export interface ResolutionTrace {
  readonly state: ResolutionState;
  readonly attempts: readonly ResolutionAttempt[];
  readonly resolvedSource?: SourceKind;
}
