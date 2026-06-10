/**
 * Checkpoint mode for freeze operations.
 *  - `none`:    no checkpoint is taken
 *  - `shallow`:  minimal checkpoint (state only, no data)
 *  - `full`:     complete checkpoint (state + data)
 */
export const CHECKPOINT_MODES = ['none', 'shallow', 'full'] as const;
export type CheckpointMode = (typeof CHECKPOINT_MODES)[number];

/**
 * FreezeRequest — describes a request to freeze a running component.
 */
export interface FreezeRequest {
  /** Identifier of the component to freeze. */
  readonly targetId: string;

  /** Human-readable reason for freezing. */
  readonly reason: string;

  /** Requested checkpoint mode. */
  readonly checkpointMode: CheckpointMode;
}

/**
 * ThawRequest — describes a request to thaw a frozen component.
 */
export interface ThawRequest {
  /** Identifier of the component to thaw. */
  readonly targetId: string;

  /**
   * Optional checkpoint ID to restore from.
   * When absent, the component resumes from its last frozen state.
   */
  readonly sourceCheckpointId?: string;

  /**
   * Desired lifecycle state after thawing.
   * Default is 'running'.
   */
  readonly desiredState?: 'running' | 'recovering';
}
