import type { CompositionNode } from 'shared';

/**
 * DirtyNodeTracker — tracks which nodes in a composition are dirty
 * (need re-rendering) based on edit operations and diffs.
 *
 * Integrates with the CompositionReconciler: after computing patches,
 * the tracker maintains the dirty set and can answer queries about
 * which subtrees need rendering.
 */
export class DirtyNodeTracker {
  private dirtyNodeIds = new Set<string>();
  private dirtyFrameRanges: Array<{ start: number; end: number }> = [];

  /** Returns all dirty node IDs. */
  get dirtyNodes(): ReadonlySet<string> {
    return this.dirtyNodeIds;
  }

  /** Marks a set of nodes as dirty. */
  markDirty(nodeIds: Set<string>): void {
    for (const id of nodeIds) {
      this.dirtyNodeIds.add(id);
    }
  }

  /** Marks a frame range as needing re-render. */
  markFrameRangeDirty(start: number, end: number): void {
    this.dirtyFrameRanges.push({ start, end });
  }

  /**
   * Returns the minimal frame range covering all dirty changes.
   * Null if no frame ranges are tracked.
   */
  getMinimalDirtyFrameRange(): { start: number; end: number } | null {
    if (this.dirtyFrameRanges.length === 0) return null;
    let start = Infinity;
    let end = -Infinity;
    for (const range of this.dirtyFrameRanges) {
      if (range.start < start) start = range.start;
      if (range.end > end) end = range.end;
    }
    return { start, end };
  }

  /**
   * Checks if a specific node is dirty.
   */
  isNodeDirty(nodeId: string): boolean {
    return this.dirtyNodeIds.has(nodeId);
  }

  /**
   * Checks if any node in the subtree rooted at nodeId is dirty.
   */
  isSubtreeDirty(rootId: string, nodes: Record<string, CompositionNode>): boolean {
    const stack = [rootId];
    while (stack.length > 0) {
      const id = stack.pop()!;
      if (this.dirtyNodeIds.has(id)) return true;
      const node = nodes[id];
      if (node) stack.push(...node.childrenIds);
    }
    return false;
  }

  /**
   * Clears all dirty state. Called after a preview render completes.
   */
  clear(): void {
    this.dirtyNodeIds.clear();
    this.dirtyFrameRanges = [];
  }

  /**
   * Returns the count of dirty nodes. 0 = nothing to re-render.
   */
  get dirtyCount(): number {
    return this.dirtyNodeIds.size;
  }
}
