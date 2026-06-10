import type { CompositionNode, SceneComposition } from 'shared';

/**
 * NodePatch — describes a single atomic change to the composition tree.
 * Uses structural sharing: only modified nodes and their ancestors are replaced.
 */
export type NodePatch =
  | { op: 'updateNode'; nodeId: string; changes: Partial<CompositionNode>; oldNode: CompositionNode }
  | { op: 'insertNode'; nodeId: string; parentId: string; index: number; node: CompositionNode }
  | { op: 'removeNode'; nodeId: string; parentId: string; removedNode: CompositionNode }
  | { op: 'reorderNode'; nodeId: string; parentId: string; fromIndex: number; toIndex: number };

/**
 * PatchSet — a collection of patches generated from an edit operation.
 * Designed for efficient application: only O(changedNodes) operations.
 */
export interface PatchSet {
  patches: NodePatch[];
  /** Set of node IDs that are marked dirty (node + all ancestors). */
  dirtyNodeIds: Set<string>;
  /** Frame range affected by the patches. */
  affectedFrameRange: { start: number; end: number } | null;
}

/**
 * CompositionReconciler — converts EditOperation results into minimal NodePatches.
 *
 * Instead of creating a full new SceneComposition for every edit,
 * this computes what changed and produces only the patches needed.
 *
 * The preview runtime uses these patches to update only dirty subtrees.
 */
export class CompositionReconciler {
  /**
   * Computes patches between two compositions (old → new).
   * Returns a PatchSet with dirty nodes and affected frame range.
   */
  reconcile(
    oldComposition: SceneComposition,
    newComposition: SceneComposition,
  ): PatchSet {
    const patches: NodePatch[] = [];
    const dirtyNodeIds = new Set<string>();
    let minFrame = Infinity;
    let maxFrame = -Infinity;

    const oldNodes = oldComposition.nodes as unknown as Record<string, CompositionNode>;
    const newNodes = newComposition.nodes as unknown as Record<string, CompositionNode>;

    const oldIds = new Set(Object.keys(oldNodes));
    const newIds = new Set(Object.keys(newNodes));

    // Removed nodes
    for (const id of oldIds) {
      if (!newIds.has(id)) {
        const oldNode = oldNodes[id];
        if (!oldNode) continue;
        patches.push({
          op: 'removeNode',
          nodeId: id,
          parentId: oldNode.parentId ?? '',
          removedNode: oldNode,
        });
        this.markDirty(oldNode, oldNodes, dirtyNodeIds);
      }
    }

    // Added or modified nodes
    for (const id of newIds) {
      const newNode = newNodes[id];
      if (!newNode) continue;

      if (!oldIds.has(id)) {
        // Inserted
        patches.push({
          op: 'insertNode',
          nodeId: id,
          parentId: newNode.parentId ?? '',
          index: this.getChildIndex(newNode, newNodes),
          node: newNode,
        });
        this.markDirty(newNode, newNodes, dirtyNodeIds);
      } else if (this.nodeChanged(oldNodes[id], newNode)) {
        // Updated
        const oldNode = oldNodes[id];
        if (!oldNode) continue;
        patches.push({
          op: 'updateNode',
          nodeId: id,
          changes: this.computeChanges(oldNode, newNode),
          oldNode,
        });
        this.markDirty(newNode, newNodes, dirtyNodeIds);

        // Track frame range from timing info
        if ('startFrame' in newNode && 'durationInFrames' in newNode) {
          const n = newNode as Record<string, unknown>;
          const start = (n.startFrame as number) ?? 0;
          const end = start + ((n.durationInFrames as number) ?? 0);
          if (start < minFrame) minFrame = start;
          if (end > maxFrame) maxFrame = end;
        }
      }
    }

    // Check for reordering
    for (const id of newIds) {
      if (!oldIds.has(id)) continue;
      const oldNode = oldNodes[id];
      const newNode = newNodes[id];
      if (!oldNode || !newNode) continue;
      if (oldNode.parentId !== newNode.parentId) {
        patches.push({
          op: 'reorderNode',
          nodeId: id,
          parentId: newNode.parentId ?? '',
          fromIndex: this.getChildIndex(oldNode, oldNodes),
          toIndex: this.getChildIndex(newNode, newNodes),
        });
        this.markDirty(newNode, newNodes, dirtyNodeIds);
      }
    }

    return {
      patches,
      dirtyNodeIds,
      affectedFrameRange:
        minFrame !== Infinity
          ? { start: minFrame, end: maxFrame }
          : null,
    };
  }

  /**
   * Checks whether two versions of the same node differ.
   */
  private nodeChanged(a: CompositionNode, b: CompositionNode): boolean {
    // Quick check: different types or visibility
    if (a.type !== b.type) return true;
    if (a.visibility !== b.visibility) return true;

    const ao = a as Record<string, unknown>;
    const bo = b as Record<string, unknown>;

    // Compare type-specific fields
    switch (a.type) {
      case 'text':
        return (
          ao.text !== bo.text ||
          ao.fontSize !== bo.fontSize ||
          ao.color !== bo.color ||
          ao.fontFamily !== bo.fontFamily
        );
      case 'video':
        return (
          ao.assetUrl !== bo.assetUrl ||
          ao.trimStart !== bo.trimStart ||
          ao.trimDuration !== bo.trimDuration
        );
      case 'effect':
        return JSON.stringify(ao.effectConfig) !== JSON.stringify(bo.effectConfig);
      case 'group':
        return ao.label !== bo.label || ao.flatten !== bo.flatten;
    }

    // Compare transform for visual nodes
    if ('transform' in a && 'transform' in b) {
      if (JSON.stringify(ao.transform) !== JSON.stringify(bo.transform)) return true;
    }

    return false;
  }

  /**
   * Computes the changed fields between old and new node.
   */
  private computeChanges(
    oldNode: CompositionNode,
    newNode: CompositionNode,
  ): Partial<CompositionNode> {
    const changes: Record<string, unknown> = {};
    const o = oldNode as Record<string, unknown>;
    const n = newNode as Record<string, unknown>;

    // Common visual fields
    if (o.visibility !== n.visibility) changes.visibility = n.visibility;
    if (o.lockState !== n.lockState) changes.lockState = n.lockState;
    if (o.zIndex !== n.zIndex) changes.zIndex = n.zIndex;
    if (o.renderLayer !== n.renderLayer) changes.renderLayer = n.renderLayer;

    // Type-specific
    switch (oldNode.type) {
      case 'text':
        if (o.text !== n.text) changes.text = n.text;
        if (o.fontSize !== n.fontSize) changes.fontSize = n.fontSize;
        if (o.color !== n.color) changes.color = n.color;
        break;
      case 'video':
        if (o.assetUrl !== n.assetUrl) changes.assetUrl = n.assetUrl;
        break;
    }

    // Transform
    if ('transform' in oldNode && 'transform' in newNode) {
      if (JSON.stringify(o.transform) !== JSON.stringify(n.transform)) {
        changes.transform = n.transform;
      }
    }

    return changes as Partial<CompositionNode>;
  }

  /**
   * Marks a node and all its ancestors as dirty.
   * When a node changes, its parent container must re-render too.
   */
  private markDirty(
    node: CompositionNode,
    nodes: Record<string, CompositionNode>,
    dirty: Set<string>,
  ): void {
    let current: CompositionNode | undefined = node;
    while (current) {
      dirty.add(current.id);
      if (current.parentId) {
        current = nodes[current.parentId];
      } else {
        break;
      }
    }
  }

  /**
   * Returns the index of a node within its parent's children list.
   */
  private getChildIndex(
    node: CompositionNode,
    nodes: Record<string, CompositionNode>,
  ): number {
    if (!node.parentId) return 0;
    const parent = nodes[node.parentId];
    if (!parent) return 0;
    return parent.childrenIds.indexOf(node.id);
  }
}
