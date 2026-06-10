import type { TimelineState } from '../timeline/timeline-state';

/**
 * Stack-based undo/redo history for the timeline.
 * Stores full TimelineState snapshots at each checkpoint.
 */
export class UndoRedoHistory {
  private undoStack: TimelineState[] = [];
  private redoStack: TimelineState[] = [];
  private maxSize: number;

  constructor(maxSize = 100) {
    this.maxSize = maxSize;
  }

  /** Records a new snapshot. Clears the redo stack. */
  push(state: TimelineState): void {
    this.undoStack.push(state);
    if (this.undoStack.length > this.maxSize) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  /** Returns the previous state, or null if undo is not available. */
  undo(currentState: TimelineState): TimelineState | null {
    const previous = this.undoStack.pop();
    if (!previous) return null;
    this.redoStack.push(currentState);
    return previous;
  }

  /** Returns the next state after an undo, or null if redo is not available. */
  redo(currentState: TimelineState): TimelineState | null {
    const next = this.redoStack.pop();
    if (!next) return null;
    this.undoStack.push(currentState);
    return next;
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  /** Clears all history. */
  reset(): void {
    this.undoStack = [];
    this.redoStack = [];
  }

  /** Returns the number of available undo steps. */
  get undoCount(): number {
    return this.undoStack.length;
  }

  /** Returns the number of available redo steps. */
  get redoCount(): number {
    return this.redoStack.length;
  }
}
