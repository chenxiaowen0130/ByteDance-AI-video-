import type { TimelineState } from './timeline-state';
import { createTimelineState } from './timeline-state';
import type { SceneComposition } from 'shared';
import type { EditOperation, ApplyOperationResult } from '../types/operation-types';
import { UndoRedoHistory } from '../history/undo-redo';
import { applyOperationToTimeline } from '../editing/edit-transaction';
import { validateOperation } from '../editing/edit-validator';
import { TimelinePlayhead } from './timeline-playhead';
import { computeRenderDiff } from '../diff/render-diff';

export interface EngineOptions {
  maxHistorySize?: number;
}

/**
 * Headless timeline engine.
 * Manages the editing state, history, and operations for a single composition.
 */
export class TimelineEngine {
  private _state: TimelineState;
  private history: UndoRedoHistory;

  constructor(composition: SceneComposition, options: EngineOptions = {}) {
    this._state = createTimelineState(composition);
    this.history = new UndoRedoHistory(options.maxHistorySize ?? 100);
  }

  /** Returns the current timeline state (read-only). */
  get state(): TimelineState {
    return this._state;
  }

  /** Returns the current composition from the state. */
  get composition(): SceneComposition {
    return this._state.composition;
  }

  // ── History ───────────────────────────────────────────────

  get canUndo(): boolean {
    return this.history.canUndo;
  }

  get canRedo(): boolean {
    return this.history.canRedo;
  }

  undo(): boolean {
    const restored = this.history.undo(this._state);
    if (!restored) return false;
    this._state = restored;
    return true;
  }

  redo(): boolean {
    const restored = this.history.redo(this._state);
    if (!restored) return false;
    this._state = restored;
    return true;
  }

  // ── Operations ────────────────────────────────────────────

  /**
   * Applies a single edit operation. Records history before applying.
   */
  apply(operation: EditOperation): ApplyOperationResult {
    // Validate
    const errors = validateOperation(operation);
    if (errors.length > 0) {
      throw new Error(
        `Operation validation failed:\n${errors.map((e) => `  ${e.code}: ${e.message}`).join('\n')}`,
      );
    }

    // Save snapshot before applying
    this.history.push(this._state);

    // Apply
    const { state: newState, result } = applyOperationToTimeline(this._state, operation);
    this._state = newState;
    return result;
  }

  /**
   * Applies multiple operations as a single atomic transaction.
   */
  applyTransaction(operations: EditOperation[]): ApplyOperationResult {
    for (const op of operations) {
      const errors = validateOperation(op);
      if (errors.length > 0) {
        throw new Error(
          `Transaction validation failed at operation ${op.type}:\n${errors.map((e) => `  ${e.code}: ${e.message}`).join('\n')}`,
        );
      }
    }

    this.history.push(this._state);

    let lastResult: ApplyOperationResult = {
      status: 'noop',
      composition: this._state.composition,
      changedNodeIds: [],
      affectedFrameRange: null,
      needsCacheInvalidation: false,
    };

    for (const op of operations) {
      const { state: newState, result } = applyOperationToTimeline(this._state, op);
      this._state = newState;
      lastResult = result;
    }

    return lastResult;
  }

  // ── Playhead ──────────────────────────────────────────────

  goToFrame(frame: number): void {
    this._state = TimelinePlayhead.goToFrame(this._state, frame);
  }

  stepForward(frames = 1): void {
    this._state = TimelinePlayhead.stepForward(this._state, frames);
  }

  stepBackward(frames = 1): void {
    this._state = TimelinePlayhead.stepBackward(this._state, frames);
  }

  togglePlay(): void {
    this._state = TimelinePlayhead.togglePlay(this._state);
  }

  advancePlayhead(): void {
    this._state = TimelinePlayhead.advance(this._state);
  }

  // ── Diff (compare current vs saved) ──────────────────────

  /**
   * Computes the diff between the current composition and a previous version.
   */
  computeDiff(previousComposition: SceneComposition) {
    return computeRenderDiff(previousComposition, this._state.composition);
  }
}
