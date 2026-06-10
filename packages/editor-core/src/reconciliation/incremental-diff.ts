import type { SceneComposition, CompositionNode } from 'shared';

/**
 * IncrementalDiff — computes the minimum set of changes between two
 * composition snapshots by comparing node fingerprints.
 *
 * Used by the partial render system to skip unchanged subtrees.
 */
export class IncrementalDiff {
  /** Maps of node fingerprints for quick comparison. */
  private fingerprints = new Map<string, string>();

  /**
   * Snapshots the current composition's fingerprints.
   * Call before making edits.
   */
  snapshot(composition: SceneComposition): void {
    this.fingerprints.clear();
    for (const [id, node] of Object.entries(composition.nodes)) {
      if (!node) continue;
      this.fingerprints.set(id, this.computeFingerprint(node));
    }
  }

  /**
   * Computes the set of nodes that changed since the last snapshot.
   * Returns both the changed node IDs and the frame range.
   */
  diff(composition: SceneComposition): {
    changedNodeIds: string[];
    addedNodeIds: string[];
    removedNodeIds: string[];
    affectedFrameRange: { start: number; end: number } | null;
  } {
    const changed: string[] = [];
    const added: string[] = [];
    const removed: string[] = [];
    let minFrame = Infinity;
    let maxFrame = -Infinity;

    const currentIds = new Set(Object.keys(composition.nodes));

    // Removed
    for (const id of this.fingerprints.keys()) {
      if (!currentIds.has(id)) {
        removed.push(id);
        changed.push(id);
      }
    }

    // Added or changed
    for (const [id, node] of Object.entries(composition.nodes)) {
      if (!node) continue;
      if (!this.fingerprints.has(id)) {
        added.push(id);
        changed.push(id);
      } else {
        const fp = this.computeFingerprint(node);
        if (fp !== this.fingerprints.get(id)) {
          changed.push(id);
        }
      }

      // Track frame range
      const n = node as Record<string, unknown>;
      if ('startFrame' in node && 'durationInFrames' in node) {
        const start = (n.startFrame as number) ?? 0;
        const end = start + ((n.durationInFrames as number) ?? 0);
        if (start < minFrame) minFrame = start;
        if (end > maxFrame) maxFrame = end;
      }
    }

    return {
      changedNodeIds: changed,
      addedNodeIds: added,
      removedNodeIds: removed,
      affectedFrameRange:
        minFrame !== Infinity ? { start: minFrame, end: maxFrame } : null,
    };
  }

  /**
   * Computes a lightweight fingerprint for a node.
   * Only includes fields that affect visual output.
   */
  private computeFingerprint(node: CompositionNode): string {
    const parts: string[] = [node.type, node.visibility];

    const n = node as Record<string, unknown>;

    // Type-specific values
    switch (node.type) {
      case 'text':
        parts.push(
          String(n.text ?? ''),
          String(n.fontSize ?? ''),
          String(n.color ?? ''),
        );
        break;
      case 'video':
        parts.push(
          String(n.assetUrl ?? ''),
          String(n.trimStart ?? ''),
          String(n.trimDuration ?? ''),
        );
        break;
      case 'effect':
        parts.push(JSON.stringify(n.effectConfig ?? {}));
        break;
      case 'group':
        parts.push(String(n.label ?? ''));
        break;
    }

    // Transform
    if ('transform' in node) {
      parts.push(JSON.stringify(n.transform));
    }

    // Children structure
    parts.push(node.childrenIds.join(','));

    return parts.join('|');
  }

  clear(): void {
    this.fingerprints.clear();
  }
}
