import type { SceneComposition } from 'shared';
import type { EditOperation, ApplyOperationResult } from '../types/operation-types';
import { TimelineEngine } from '../timeline/timeline-engine';
import { PartialRenderRuntime } from './partial-render-runtime';
import { PreviewRuntime } from './preview-runtime';
import { SynchronizationRuntime } from './synchronization-runtime';

export interface EditingSession {
  engine: TimelineEngine;
  partialRender: PartialRenderRuntime;
  preview: PreviewRuntime;
  sync: SynchronizationRuntime;
}

/**
 * Creates a new editing session for a composition.
 * This is the main entry point for the editing runtime.
 */
export function createEditingSession(
  composition: SceneComposition,
): EditingSession {
  return {
    engine: new TimelineEngine(composition),
    partialRender: new PartialRenderRuntime(),
    preview: new PreviewRuntime(),
    sync: new SynchronizationRuntime(),
  };
}

/**
 * Applies an edit and returns the full result including diff and cache info.
 */
export function editAndSync(
  session: EditingSession,
  operation: EditOperation,
): ApplyOperationResult & { invalidatedNodeIds: string[] } {
  const oldComposition = session.engine.composition;
  const result = session.engine.apply(operation);

  const syncResult = session.sync.syncAfterEdit(
    oldComposition,
    result.composition,
    [operation],
  );

  return {
    ...result,
    invalidatedNodeIds: syncResult.invalidatedNodeIds,
  };
}
