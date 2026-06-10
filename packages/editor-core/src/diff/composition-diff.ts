import type { SceneComposition, CompositionNode } from 'shared';
import type { FrameRange } from 'shared';

/**
 * Result of comparing two composition states.
 */
export interface CompositionDiffResult {
  /** Node IDs that were added, removed, or modified. */
  changedNodeIds: string[];
  /** Nodes present in the new composition but not the old one. */
  addedNodeIds: string[];
  /** Nodes present in the old composition but removed from the new one. */
  removedNodeIds: string[];
  /** Frame range affected by the changes. */
  affectedFrameRange: FrameRange | null;
  /** Whether the diff can be partially rendered. */
  canPartialRender: boolean;
  /** Summary of the types of changes. */
  changeSummary: {
    hasVisualChange: boolean;
    hasTextChange: boolean;
    hasStructureChange: boolean;
    totalChanges: number;
  };
}

/**
 * Diffs two composition states and returns what changed.
 * Used by the partial render runtime to determine what needs re-rendering.
 */
export function diffCompositions(
  oldComposition: SceneComposition,
  newComposition: SceneComposition,
): CompositionDiffResult {
  const oldNodes = oldComposition.nodes as unknown as Record<string, import('shared').CompositionNode>;
  const newNodes = newComposition.nodes as unknown as Record<string, import('shared').CompositionNode>;
  const changedNodeIds: string[] = [];
  const addedNodeIds: string[] = [];
  const removedNodeIds: string[] = [];
  let minFrame = Infinity;
  let maxFrame = -Infinity;
  let hasVisualChange = false;
  let hasTextChange = false;
  let hasStructureChange = false;

  const oldIds = new Set(Object.keys(oldNodes));
  const newIds = new Set(Object.keys(newNodes));

  // Find added nodes
  for (const id of newIds) {
    if (!oldIds.has(id)) {
      addedNodeIds.push(id);
      changedNodeIds.push(id);
      hasStructureChange = true;
    }
  }

  // Find removed nodes
  for (const id of oldIds) {
    if (!newIds.has(id)) {
      removedNodeIds.push(id);
      changedNodeIds.push(id);
      hasStructureChange = true;
    }
  }

  // Find modified nodes
  for (const id of newIds) {
    if (!oldIds.has(id)) continue;

    const oldNode = oldNodes[id];
    const newNode = newNodes[id];
    if (!oldNode || !newNode) continue;

    const nodeDiff = diffNodes(oldNode, newNode);
    if (nodeDiff.hasChanges) {
      changedNodeIds.push(id);
      if (nodeDiff.hasVisualChange) hasVisualChange = true;
      if (nodeDiff.hasTextChange) hasTextChange = true;
      if (nodeDiff.hasStructureChange) hasStructureChange = true;

      // Track affected frame range from node timing
      if ('startFrame' in newNode && 'durationInFrames' in newNode) {
        const start = (newNode as Record<string, unknown>).startFrame as number;
        const end = start + ((newNode as Record<string, unknown>).durationInFrames as number);
        if (start < minFrame) minFrame = start;
        if (end > maxFrame) maxFrame = end;
      }
    }
  }

  // If no frame range was computed from node changes, use full range
  const affectedFrameRange: FrameRange | null =
    minFrame !== Infinity && maxFrame !== -Infinity
      ? { start: minFrame as never, end: maxFrame as never }
      : changedNodeIds.length > 0
        ? { start: 0 as never, end: newComposition.durationInFrames as never }
        : null;

  const totalChanges =
    addedNodeIds.length + removedNodeIds.length + (changedNodeIds.length - addedNodeIds.length - removedNodeIds.length);

  return {
    changedNodeIds: [...new Set(changedNodeIds)],
    addedNodeIds,
    removedNodeIds,
    affectedFrameRange,
    canPartialRender: !hasStructureChange,
    changeSummary: {
      hasVisualChange,
      hasTextChange,
      hasStructureChange,
      totalChanges,
    },
  };
}

/**
 * Compares two versions of the same node and returns what changed.
 */
function diffNodes(
  oldNode: CompositionNode,
  newNode: CompositionNode,
): {
  hasChanges: boolean;
  hasVisualChange: boolean;
  hasTextChange: boolean;
  hasStructureChange: boolean;
} {
  const o = oldNode as Record<string, unknown>;
  const n = newNode as Record<string, unknown>;
  const hasVisualChange =
    oldNode.type !== newNode.type ||
    o.visibility !== n.visibility ||
    o.zIndex !== n.zIndex ||
    o.renderLayer !== n.renderLayer ||
    o.blendMode !== n.blendMode;

  let hasTextChange = false;
  let hasStructureChange = false;

  // Type-specific comparisons
  if (oldNode.type === 'text' && newNode.type === 'text') {
    hasTextChange = o.text !== n.text || o.fontSize !== n.fontSize || o.color !== n.color;
  }

  if ('transform' in oldNode && 'transform' in newNode) {
    const ot = JSON.stringify(o.transform);
    const nt = JSON.stringify(n.transform);
    if (ot !== nt) {
      Object.assign(hasVisualChange, true);
    }
  }

  // Children structure
  if (JSON.stringify(o.childrenIds) !== JSON.stringify(n.childrenIds)) {
    hasStructureChange = true;
  }

  return {
    hasChanges: hasVisualChange || hasTextChange || hasStructureChange,
    hasVisualChange,
    hasTextChange,
    hasStructureChange,
  };
}
