import type { LifecycleState } from './lifecycle-state';

/**
 * Checkpoint — a snapshot of lifecycle state at a point in time,
 * used for recovery and replay.
 */
export interface Checkpoint {
  /** Unique checkpoint identifier. */
  readonly checkpointId: string;

  /** The lifecycle state captured at this checkpoint. */
  readonly state: LifecycleState;

  /**
   * Monotonic sequence number.
   * Higher values indicate later checkpoints.
   */
  readonly sequence: number;

  /**
   * Optional schema version at the time of this checkpoint.
   * Stored as an opaque string — validated by runtime-schema if needed.
   */
  readonly schemaVersion?: string;

  /**
   * Optional causal key for this checkpoint.
   * Stored as an opaque string — validated by execution-law if needed.
   */
  readonly causalKey?: string;

  /**
   * Optional replay token in effect at checkpoint time.
   * Stored as an opaque string.
   */
  readonly replayToken?: string;
}
