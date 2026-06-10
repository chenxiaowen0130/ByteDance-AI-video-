import type { SceneComposition, CompositionNode } from 'shared';

const CHUNK_SIZE = 30; // frames

interface ClipChunk {
  startFrame: number;
  endFrame: number;
  nodeIds: string[];
}

/**
 * CompositionStream — enables lazy loading and streaming of large compositions.
 * Only clips intersecting the current viewport are hydrated into the timeline.
 *
 * Architecture:
 *  - Full composition is stored as metadata
 *  - Clip data is chunked by frame ranges
 *  - Viewport queries return only visible clips
 *  - Unused chunks can be evicted from memory
 */
export class CompositionStream {
  private chunks: Map<number, ClipChunk> = new Map();
  private nodeCache = new Map<string, CompositionNode>();

  /**
   * Indexes a full composition into chunks for streaming.
   * Call once when the composition is first loaded.
   */
  index(composition: SceneComposition): void {
    this.chunks.clear();
    for (const node of Object.values(composition.nodes)) {
      if (!node || !('startFrame' in node)) continue;
      const n = node as Record<string, unknown>;
      const start = (n.startFrame as number) ?? 0;
      const end = start + ((n.durationInFrames as number) ?? 0);

      // Assign node to all chunks it overlaps
      let chunkStart = Math.floor(start / CHUNK_SIZE) * CHUNK_SIZE;
      while (chunkStart < end) {
        const chunkEnd = chunkStart + CHUNK_SIZE;
        let chunk = this.chunks.get(chunkStart);
        if (!chunk) {
          chunk = { startFrame: chunkStart, endFrame: chunkEnd, nodeIds: [] };
          this.chunks.set(chunkStart, chunk);
        }
        chunk.nodeIds.push(node.id);
        chunkStart += CHUNK_SIZE;
      }
    }
  }

  /**
   * Returns node IDs visible within a viewport frame range.
   * Only these nodes need to be hydrated into the timeline.
   */
  queryViewport(startFrame: number, endFrame: number): string[] {
    const visibleIds = new Set<string>();
    let chunkStart = Math.floor(startFrame / CHUNK_SIZE) * CHUNK_SIZE;
    while (chunkStart <= endFrame) {
      const chunk = this.chunks.get(chunkStart);
      if (chunk) {
        for (const id of chunk.nodeIds) {
          visibleIds.add(id);
        }
      }
      chunkStart += CHUNK_SIZE;
    }
    return Array.from(visibleIds);
  }

  /**
   * Returns the total number of chunks in the index.
   */
  get chunkCount(): number {
    return this.chunks.size;
  }

  /**
   * Evicts chunks outside the viewport to free memory.
   */
  evictOutside(viewportStart: number, viewportEnd: number): void {
    const keepStart = Math.floor(viewportStart / CHUNK_SIZE) * CHUNK_SIZE;
    const toRemove: number[] = [];
    for (const [frameStart] of this.chunks) {
      if (frameStart < keepStart - CHUNK_SIZE * 2 || frameStart > viewportEnd + CHUNK_SIZE * 2) {
        toRemove.push(frameStart);
      }
    }
    for (const key of toRemove) {
      this.chunks.delete(key);
    }
  }

  clear(): void {
    this.chunks.clear();
    this.nodeCache.clear();
  }
}
