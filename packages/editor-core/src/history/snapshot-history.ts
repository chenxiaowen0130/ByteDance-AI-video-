import type { TimelineState } from '../timeline/timeline-state';
import {
  createHistoryState,
  pushHistoryEntry,
  undoHistory,
  redoHistory,
  getCurrentHistoryEntry,
  canUndoHistory,
  canRedoHistory,
  type HistoryState,
  type HistoryEntry,
} from 'memory-fabric';

/**
 * Snapshot-based history that stores full state copies at checkpoints.
 * Each checkpoint captures the entire editing state for reliable undo/redo.
 *
 * Internally delegates cursor/entry management to memory-fabric's
 * immutable history operations. Public API is unchanged.
 */
export class SnapshotHistory {
  private state: HistoryState<TimelineState>;
  private maxSnapshots: number;

  constructor(maxSnapshots = 50) {
    this.maxSnapshots = maxSnapshots;
    this.state = createHistoryState<TimelineState>();
  }

  /** Creates a new checkpoint. */
  checkpoint(state: TimelineState): void {
    const cloned: TimelineState = JSON.parse(JSON.stringify(state)) as TimelineState;
    const entry: HistoryEntry<TimelineState> = {
      id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sequence: this.state.entries.length,
      value: cloned,
    };
    this.state = pushHistoryEntry(this.state, entry, {
      maxEntries: this.maxSnapshots,
      truncateFutureOnPush: true,
    });
  }

  /** Reverts to the previous checkpoint. Returns the restored state or null. */
  undo(): TimelineState | null {
    if (!canUndoHistory(this.state)) return null;
    this.state = undoHistory(this.state);
    const entry = getCurrentHistoryEntry(this.state);
    if (!entry) return null;
    return JSON.parse(JSON.stringify(entry.value)) as TimelineState;
  }

  /** Advances to the next checkpoint after an undo. Returns the restored state or null. */
  redo(): TimelineState | null {
    if (!canRedoHistory(this.state)) return null;
    this.state = redoHistory(this.state);
    const entry = getCurrentHistoryEntry(this.state);
    if (!entry) return null;
    return JSON.parse(JSON.stringify(entry.value)) as TimelineState;
  }

  get canUndo(): boolean {
    return canUndoHistory(this.state);
  }

  get canRedo(): boolean {
    return canRedoHistory(this.state);
  }

  clear(): void {
    this.state = createHistoryState<TimelineState>();
  }
}
