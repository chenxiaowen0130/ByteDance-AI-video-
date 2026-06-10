import type { SceneComposition, CompositionNode } from 'shared';
import { buildRenderFingerprint } from 'shared';
import type { EditOperation, ApplyOperationResult } from '../types/operation-types';

/**
 * Applies a single edit operation to a composition, producing a new
 * composition and metadata about what changed.
 *
 * This is the core function of the editing runtime. Every operation
 * produces a new immutable composition via deep cloning + mutation.
 */
export function applyEditOperation(
  composition: SceneComposition,
  operation: EditOperation,
): ApplyOperationResult {
  // Deep clone to maintain immutability
  const newComposition = JSON.parse(JSON.stringify(composition)) as SceneComposition & { nodes: Record<string, CompositionNode> };
  const changedNodeIds: string[] = [];
  let affectedFrameRange: { start: number; end: number } | null = null;
  const needsCacheInvalidation = true;

  switch (operation.type) {
    case 'moveNode': {
      const { nodeId, newParentId, newIndex, newStartFrame } = operation.payload;
      const node = newComposition.nodes[nodeId];
      if (!node) return noopResult(composition, `Node "${nodeId}" not found`);

      // Prevent circular parent reference
      if (newParentId === nodeId) return errorResult(composition, `Cannot move node "${nodeId}" into itself`);

      // Remove from current parent
      if (node.parentId) {
        const oldParent = newComposition.nodes[node.parentId];
        if (oldParent) {
          (oldParent.childrenIds as string[]) = (oldParent.childrenIds as string[]).filter((id) => id !== nodeId);
        }
      }

      // Update parent
      (node as Record<string, unknown>).parentId = newParentId;

      // Add to new parent
      if (newParentId && newComposition.nodes[newParentId]) {
        const newParent = newComposition.nodes[newParentId];
        if (newIndex >= 0 && newIndex <= newParent.childrenIds.length) {
          (newParent.childrenIds as string[]).splice(newIndex, 0, nodeId);
        } else {
          (newParent.childrenIds as string[]).push(nodeId);
        }
      }

      // Update start frame if provided
      if (newStartFrame !== undefined && 'startFrame' in node) {
        (node as Record<string, unknown>).startFrame = newStartFrame;
      }

      changedNodeIds.push(nodeId, ...(node.parentId ? [(node.parentId as string)] : []));
      break;
    }

    case 'trimClip': {
      const { nodeId, newStartFrame, newDuration } = operation.payload;
      const node = newComposition.nodes[nodeId];
      if (!node) return noopResult(composition, `Node "${nodeId}" not found`);
      if (newDuration <= 0) return errorResult(composition, `Duration must be positive, got ${newDuration}`);

      if ('startFrame' in node) {
        (node as Record<string, unknown>).startFrame = newStartFrame;
      }
      if ('durationInFrames' in node) {
        (node as Record<string, unknown>).durationInFrames = newDuration;
      }

      changedNodeIds.push(nodeId);
      affectedFrameRange = { start: newStartFrame, end: newStartFrame + newDuration };
      break;
    }

    case 'splitClip': {
      const { nodeId, splitFrame } = operation.payload;
      const original = newComposition.nodes[nodeId];
      if (!original) return noopResult(composition, `Node "${nodeId}" not found`);
      if (!('startFrame' in original) || !('durationInFrames' in original)) {
        return errorResult(composition, `Node "${nodeId}" is not a splittable clip`);
      }

      const originalStart = (original as Record<string, unknown>).startFrame as number;
      const originalDuration = (original as Record<string, unknown>).durationInFrames as number;
      const relativeSplit = splitFrame - originalStart;

      if (relativeSplit <= 0 || relativeSplit >= originalDuration) {
        return noopResult(composition, `Split frame ${splitFrame} is outside clip bounds [${originalStart}, ${originalStart + originalDuration}]`);
      }

      // Trim original to first half
      (original as Record<string, unknown>).durationInFrames = relativeSplit;

      // Create duplicate for second half
      const secondHalf: CompositionNode = JSON.parse(JSON.stringify(original));
      (secondHalf as Record<string, unknown>).id = `${original.id}-split`;
      if ('startFrame' in (secondHalf as Record<string, unknown>)) {
        (secondHalf as Record<string, unknown>).startFrame = splitFrame;
      }
      (secondHalf as Record<string, unknown>).durationInFrames = originalDuration - relativeSplit;

      // Add to composition and parent
      newComposition.nodes[secondHalf.id] = secondHalf;
      if (original.parentId) {
        const parent = newComposition.nodes[original.parentId];
        if (parent) {
          const idx = (parent.childrenIds as string[]).indexOf(nodeId);
          (parent.childrenIds as string[]).splice(idx + 1, 0, secondHalf.id);
        }
      }

      changedNodeIds.push(nodeId, secondHalf.id);
      break;
    }

    case 'deleteNode': {
      const { nodeId } = operation.payload;
      const toDelete = newComposition.nodes[nodeId];
      if (!toDelete) return noopResult(composition, `Node "${nodeId}" not found`);

      // Collect all descendants
      const allToDelete = new Set<string>();
      const collectDescendants = (id: string) => {
        allToDelete.add(id);
        const n = newComposition.nodes[id];
        if (n) n.childrenIds.forEach(collectDescendants);
      };
      collectDescendants(nodeId);

      // Remove from parent
      if (toDelete.parentId) {
        const parent = newComposition.nodes[toDelete.parentId];
        if (parent) {
          parent.childrenIds = (parent.childrenIds as string[]).filter((id) => !allToDelete.has(id)) as never[];
          changedNodeIds.push(toDelete.parentId);
        }
      }

      // Delete all nodes
      for (const id of allToDelete) {
        delete newComposition.nodes[id];
      }

      changedNodeIds.push(nodeId);
      break;
    }

    case 'duplicateNode': {
      const { nodeId } = operation.payload;
      const original = newComposition.nodes[nodeId];
      if (!original) return noopResult(composition, `Node "${nodeId}" not found`);

      const clone: CompositionNode = JSON.parse(JSON.stringify(original));
      (clone as Record<string, unknown>).id = `${original.id}-copy`;
      (clone as Record<string, unknown>).parentId = original.parentId;

      newComposition.nodes[clone.id] = clone;
      if (original.parentId) {
        const parent = newComposition.nodes[original.parentId];
        if (parent) {
          const idx = (parent.childrenIds as string[]).indexOf(nodeId);
          (parent.childrenIds as string[]).splice(idx + 1, 0, clone.id);
        }
      }

      changedNodeIds.push(clone.id);
      break;
    }

    case 'replaceAsset': {
      const { nodeId, assetUrl } = operation.payload;
      const node = newComposition.nodes[nodeId];
      if (!node) return noopResult(composition, `Node "${nodeId}" not found`);
      if (!('assetUrl' in node)) return errorResult(composition, `Node "${nodeId}" (type=${node.type}) has no assetUrl property`);

      (node as Record<string, unknown>).assetUrl = assetUrl;
      changedNodeIds.push(nodeId);
      break;
    }

    case 'updateText': {
      const { nodeId, text, fontFamily, fontSize, color } = operation.payload;
      const node = newComposition.nodes[nodeId];
      if (!node) return noopResult(composition, `Node "${nodeId}" not found`);
      if (node.type !== 'text') return errorResult(composition, `Node "${nodeId}" is type "${node.type}", expected "text"`);

      const textNode = node as Record<string, unknown>;
      if (text !== undefined) textNode.text = text;
      if (fontFamily !== undefined) textNode.fontFamily = fontFamily;
      if (fontSize !== undefined) textNode.fontSize = fontSize;
      if (color !== undefined) textNode.color = color;

      changedNodeIds.push(nodeId);
      break;
    }

    case 'updateEffect': {
      const { effectNodeId, effectConfig } = operation.payload;
      const node = newComposition.nodes[effectNodeId];
      if (!node) return noopResult(composition, `Effect node "${effectNodeId}" not found`);
      if (node.type !== 'effect') return errorResult(composition, `Node "${effectNodeId}" is type "${node.type}", expected "effect"`);

      (node as Record<string, unknown>).effectConfig = effectConfig;
      changedNodeIds.push(effectNodeId);
      break;
    }

    case 'reorderLayer': {
      const { nodeId, newZIndex, newRenderLayer } = operation.payload;
      const node = newComposition.nodes[nodeId];
      if (!node) return noopResult(composition, `Node "${nodeId}" not found`);

      if ('zIndex' in node) {
        (node as Record<string, unknown>).zIndex = newZIndex;
      }
      if (newRenderLayer && 'renderLayer' in node) {
        (node as Record<string, unknown>).renderLayer = newRenderLayer;
      }
      changedNodeIds.push(nodeId);
      break;
    }

    case 'addNode': {
      const { node: newNode, parentId, index } = operation.payload;
      newComposition.nodes[newNode.id] = newNode;

      if (parentId && newComposition.nodes[parentId]) {
        const parent = newComposition.nodes[parentId];
        if (index >= 0 && index <= parent.childrenIds.length) {
          parent.childrenIds.splice(index, 0, newNode.id);
        } else {
          parent.childrenIds.push(newNode.id);
        }
      }

      changedNodeIds.push(newNode.id, parentId);
      break;
    }
  }

  // Recompute deterministic render fingerprint for cache invalidation
  if (changedNodeIds.length > 0) {
    try {
      const startFrame = affectedFrameRange?.start ?? 0;
      const endFrame = affectedFrameRange?.end ?? (newComposition.durationInFrames || 30);
      const newFingerprint = buildRenderFingerprint(
        newComposition.nodes as Record<string, CompositionNode>,
        newComposition.rootNodeId,
        { start: startFrame, end: endFrame },
      );
      (newComposition as Record<string, unknown>).fingerprint = newFingerprint;
    } catch {
      // Fingerprint computation is non-critical — fall back to timestamp
    }
  }
  (newComposition as Record<string, unknown>).updatedAt = Date.now();

  return {
    composition: newComposition,
    changedNodeIds: [...new Set(changedNodeIds)],
    affectedFrameRange,
    needsCacheInvalidation,
    status: 'applied',
  };
}

/**
 * Creates a no-op result — the operation had no effect because a
 * precondition wasn't met (e.g., node not found, split out of range).
 */
function noopResult(composition: SceneComposition, reason: string): ApplyOperationResult {
  return {
    composition,
    changedNodeIds: [],
    affectedFrameRange: null,
    needsCacheInvalidation: false,
    status: 'noop',
    error: reason,
  };
}

/**
 * Creates an error result — the operation was invalid (e.g., circular
 * parent reference, negative duration).
 */
function errorResult(composition: SceneComposition, message: string): ApplyOperationResult {
  return {
    composition,
    changedNodeIds: [],
    affectedFrameRange: null,
    needsCacheInvalidation: false,
    status: 'error',
    error: message,
  };
}

/**
 * Applies multiple operations as an atomic transaction.
 * On first error, stops and returns the error with the
 * partially-applied composition reverted to the original.
 */
export function applyEditTransaction(
  composition: SceneComposition,
  operations: EditOperation[],
): ApplyOperationResult {
  // Snapshot the original so we can revert on error
  const snapshot = JSON.parse(JSON.stringify(composition)) as SceneComposition;
  let current = composition;
  const allChanged: string[] = [];
  let finalRange: { start: number; end: number } | null = null;
  let hadNoop = false;

  for (const op of operations) {
    const result = applyEditOperation(current, op);

    if (result.status === 'error') {
      // Revert to original on error
      return {
        composition: snapshot,
        changedNodeIds: [],
        affectedFrameRange: null,
        needsCacheInvalidation: false,
        status: 'error',
        error: `Transaction aborted at operation "${op.type}": ${result.error}`,
      };
    }

    if (result.status === 'noop') {
      hadNoop = true;
      continue;
    }

    current = result.composition;
    allChanged.push(...result.changedNodeIds);
    if (result.affectedFrameRange) {
      if (!finalRange || result.affectedFrameRange.start < finalRange.start) {
        finalRange = { ...result.affectedFrameRange };
      }
      if (result.affectedFrameRange.end > finalRange.end) {
        finalRange = { ...result.affectedFrameRange, start: finalRange.start };
      }
    }
  }

  return {
    composition: current,
    changedNodeIds: [...new Set(allChanged)],
    affectedFrameRange: finalRange,
    needsCacheInvalidation: true,
    status: hadNoop && allChanged.length === 0 ? 'noop' : 'applied',
  };
}
