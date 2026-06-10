import type { SceneComposition } from 'shared';
import type { PatchSet } from './composition-reconciler';
import { CompositionReconciler } from './composition-reconciler';

/**
 * RenderInvalidation — determines which parts of the preview need
 * re-rendering after an edit, using the reconciliation patch set.
 */
export class RenderInvalidation {
  private reconciler = new CompositionReconciler();

  /**
   * Given an old and new composition, computes which subtrees need re-rendering.
   * Returns the minimum set of node IDs and frame ranges to invalidate.
   */
  computeInvalidation(
    oldComposition: SceneComposition,
    newComposition: SceneComposition,
  ): {
    /** Node IDs whose renders must be regenerated. */
    dirtyNodeIds: string[];
    /** Frame range that needs re-rendering. null = full range. */
    affectedFrameRange: { start: number; end: number } | null;
    /** Whether the change can be partially rendered. */
    canPartialRender: boolean;
    /** Total number of affected nodes (including ancestors). */
    affectedNodeCount: number;
  } {
    const patchSet: PatchSet = this.reconciler.reconcile(oldComposition, newComposition);

    const dirtyNodeIds = Array.from(patchSet.dirtyNodeIds);
    const isStructureChange = patchSet.patches.some(
      (p) => p.op === 'insertNode' || p.op === 'removeNode',
    );

    return {
      dirtyNodeIds,
      affectedFrameRange: patchSet.affectedFrameRange,
      canPartialRender: !isStructureChange && dirtyNodeIds.length < 5,
      affectedNodeCount: dirtyNodeIds.length,
    };
  }
}
