import type { TimelineState } from '../timeline/timeline-state';
import type { EditOperation, ApplyOperationResult } from '../types/operation-types';
import { applyEditOperation } from './edit-operation';
import { updateTimelineState } from '../timeline/timeline-state';

/**
 * Applies an operation to the timeline state.
 * Returns a new TimelineState with the updated composition and metadata.
 */
export function applyOperationToTimeline(
  state: TimelineState,
  operation: EditOperation,
): { state: TimelineState; result: ApplyOperationResult } {
  const result = applyEditOperation(state.composition, operation);

  const newState = updateTimelineState(state, {
    composition: result.composition,
  });

  return { state: newState, result };
}

/**
 * Applies a batch of operations atomically to the timeline state.
 */
export function applyTransactionToTimeline(
  state: TimelineState,
  operations: EditOperation[],
): { state: TimelineState; result: ApplyOperationResult } {
  let current = state;
  let lastResult: ApplyOperationResult = {
    status: 'noop',
    composition: current.composition,
    changedNodeIds: [],
    affectedFrameRange: null,
    needsCacheInvalidation: false,
  };

  for (const op of operations) {
    const { state: newState, result } = applyOperationToTimeline(current, op);
    current = newState;
    lastResult = result;
  }

  return { state: current, result: lastResult };
}
