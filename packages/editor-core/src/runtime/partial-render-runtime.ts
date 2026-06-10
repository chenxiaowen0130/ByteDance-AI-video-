import type { SceneComposition, PartialRenderConfig } from 'shared';
import { diffCompositions } from '../diff/composition-diff';
import { computeRenderDiff } from '../diff/render-diff';

/**
 * Partial Render Runtime — determines what needs to be re-rendered
 * after an edit and produces the minimal render instruction.
 */
export class PartialRenderRuntime {
  /**
   * Computes the minimal render config needed after an edit.
   * Returns null if the change doesn't require any re-rendering.
   */
  computePartialRender(
    oldComposition: SceneComposition,
    newComposition: SceneComposition,
  ): Partial<PartialRenderConfig> | null {
    const diff = diffCompositions(oldComposition, newComposition);

    // If nothing changed, no render needed
    if (diff.changedNodeIds.length === 0) return null;

    // If structure changed, must re-render full scene
    if (diff.changeSummary.hasStructureChange) {
      return {
        sceneIds: ['*'],
        frameRange: null as never,
        invalidateCache: true,
      } as unknown as Partial<PartialRenderConfig>;
    }

    // Partial render possible — only render affected range
    const result = computeRenderDiff(oldComposition, newComposition);
    if (result.partialRenderConfig) {
      return result.partialRenderConfig;
    }

    // Fallback: render the affected frame range
    if (diff.affectedFrameRange) {
      return {
        sceneIds: ['*'],
        frameRange: diff.affectedFrameRange as { start: never; end: never },
        invalidateCache: true,
      } as unknown as Partial<PartialRenderConfig>;
    }

    return null;
  }

  /**
   * Returns the set of node IDs whose cached renders need invalidation.
   */
  getCacheInvalidationNodes(
    oldComposition: SceneComposition,
    newComposition: SceneComposition,
  ): string[] {
    const diff = diffCompositions(oldComposition, newComposition);
    return [
      ...diff.changedNodeIds,
      ...diff.addedNodeIds,
      ...diff.removedNodeIds,
    ];
  }
}
