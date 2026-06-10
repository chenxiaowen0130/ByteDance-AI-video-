import type { SourceKind } from './refs';
import type { SnapshotRef, ReplayRef, CacheRef, SourceRef } from './refs';

/**
 * Status of a materialization attempt.
 */
export type MaterializationStatus = 'hit' | 'miss' | 'stale' | 'failed';

/**
 * MaterializationResult — describes the outcome of resolving data
 * through the memory fabric.
 *
 * This is a pure contract — no actual data payload is included.
 */
export interface MaterializationResult {
  /** Resolution status. */
  readonly status: MaterializationStatus;

  /** Which source kind resolved the data. */
  readonly resolvedSourceKind: SourceKind;

  /**
   * The concrete ref that was used.
   * Exactly one of these will be set based on resolvedSourceKind.
   */
  readonly ref: SnapshotRef | ReplayRef | CacheRef | SourceRef;

  /** Optional human-readable diagnostic message. */
  readonly diagnostics?: string;
}
