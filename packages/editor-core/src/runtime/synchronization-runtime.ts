import type { SceneComposition, RenderCacheMetadata } from 'shared';
import type { EditOperation } from '../types/operation-types';
import { diffCompositions } from '../diff/composition-diff';

/**
 * Synchronization Runtime — keeps the editor state, composition tree,
 * render cache, and workflow state in sync after edits.
 */
export class SynchronizationRuntime {
  /**
   * Synchronizes the composition tree after an edit operation.
   * Returns the set of cache keys that need invalidation.
   */
  syncAfterEdit(
    oldComposition: SceneComposition,
    newComposition: SceneComposition,
    _operations: EditOperation[],
  ): {
    invalidatedNodeIds: string[];
    shouldRegenerateFingerprint: boolean;
  } {
    const diff = diffCompositions(oldComposition, newComposition);

    return {
      invalidatedNodeIds: diff.changedNodeIds,
      shouldRegenerateFingerprint: diff.changedNodeIds.length > 0,
    };
  }

  /**
   * Updates the composition fingerprint after edits.
   * Returns a new composition with updated fingerprint metadata.
   */
  updateFingerprint(composition: SceneComposition): SceneComposition {
    return {
      ...composition,
      fingerprint: {
        ...composition.fingerprint,
        graphHash: `edited-v${Date.now()}`,
      },
      updatedAt: Date.now() as never,
    };
  }

  /**
   * Determines whether the render cache for a specific node is still valid
   * given a set of changed node IDs.
   */
  isNodeCacheValid(
    nodeId: string,
    changedNodeIds: string[],
    nodeCache: Map<string, RenderCacheMetadata>,
  ): boolean {
    if (changedNodeIds.includes(nodeId)) return false;
    const cached = nodeCache.get(nodeId);
    if (!cached) return false;
    return true;
  }
}
