import type { SceneComposition } from 'shared';
import type { CompositionDiffResult } from './composition-diff';
import { diffCompositions } from './composition-diff';
import type { PartialRenderConfig } from 'shared';

/**
 * Generates a PartialRenderConfig from a composition diff.
 * This connects the editing system to the rendering system.
 */
export function diffToPartialRenderConfig(
  diff: CompositionDiffResult,
): Partial<PartialRenderConfig> | null {
  if (!diff.canPartialRender || diff.changedNodeIds.length === 0) {
    return null;
  }

  // If the diff has an affected frame range, use it
  if (diff.affectedFrameRange) {
    return {
      sceneIds: [diff.changedNodeIds.join(',')],
      frameRange: diff.affectedFrameRange as { start: never; end: never },
      invalidateCache: true,
    } as unknown as Partial<PartialRenderConfig>;
  }

  return null;
}

/**
 * Computes the render diff between two compositions and produces
 * invalidation instructions for the render cache.
 */
export function computeRenderDiff(
  oldComposition: SceneComposition,
  newComposition: SceneComposition,
): {
  compositionDiff: CompositionDiffResult;
  partialRenderConfig: Partial<PartialRenderConfig> | null;
  cacheInvalidationNodeIds: string[];
} {
  const compositionDiff = diffCompositions(oldComposition, newComposition);
  const partialRenderConfig = diffToPartialRenderConfig(compositionDiff);

  // All changed nodes need cache invalidation
  const cacheInvalidationNodeIds = [...compositionDiff.changedNodeIds];

  return {
    compositionDiff,
    partialRenderConfig,
    cacheInvalidationNodeIds,
  };
}
