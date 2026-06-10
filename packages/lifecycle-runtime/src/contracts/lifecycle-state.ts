/**
 * lifecycle-runtime — Immutable lifecycle contracts.
 *
 * Defines the foundational types for lifecycle state management,
 * checkpointing, freeze/thaw, and recovery planning. Everything here
 * is a pure contract — no process control, no signals, no I/O.
 */

/**
 * LifecycleState — the canonical lifecycle state enum for any
 * runtime component (workflow, job, process, service).
 */
export const LIFECYCLE_STATES = [
  'initialized',
  'running',
  'freezing',
  'frozen',
  'thawing',
  'recovering',
  'failed',
  'completed',
  'terminated',
] as const;
export type LifecycleState = (typeof LIFECYCLE_STATES)[number];
