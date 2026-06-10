import type { NodeCacheMetadata, SceneComposition } from 'shared';
import { getCachedNodeFingerprint } from './fingerprint-cache';
import type { CacheStore, CacheLookupResult, CacheEntry } from 'memory-fabric';

/**
 * Render cache store — keeps metadata about previously rendered
 * nodes and subtrees. This allows the render pipeline to skip
 * re-rendering unchanged parts of the composition.
 */
class RenderCacheStore {
  private entries = new Map<string, NodeCacheMetadata>();

  get(nodeId: string): NodeCacheMetadata | undefined {
    return this.entries.get(nodeId);
  }

  set(metadata: NodeCacheMetadata): void {
    this.entries.set(metadata.nodeId, metadata);
  }

  has(nodeId: string): boolean {
    return this.entries.has(nodeId);
  }

  /**
   * Removes cache entries for a node and all its descendants.
   */
  invalidateSubtree(composition: SceneComposition, rootId: string): void {
    const stack = [rootId];
    while (stack.length > 0) {
      const id = stack.pop()!;
      this.entries.delete(id);
      const nodes = composition.nodes as Record<string, import('shared').CompositionNode>;
    const node = nodes[id];
      if (node) {
        stack.push(...node.childrenIds);
      }
    }
  }

  invalidateAll(): void {
    this.entries.clear();
  }

  /** Returns true if the cached fingerprint matches the current node fingerprint. */
  isCacheValid(composition: SceneComposition, nodeId: string): boolean {
    const cached = this.entries.get(nodeId);
    if (!cached) return false;
    const currentFp = getCachedNodeFingerprint(composition, nodeId);
    return cached.fingerprint === currentFp;
  }
}

export const renderCacheStore = new RenderCacheStore();

/**
 * CacheStore adapter wrapping the render cache store.
 *
 * Provides the generic CacheStore<K, V> protocol over the existing
 * RenderCacheStore, mapping the original `get`/`set`/`has`/`delete`
 * methods to the memory-fabric protocol without changing any existing
 * public API.
 *
 * The existing `renderCacheStore` singleton is unchanged — consumers
 * that import it directly continue to work as before.
 */
export const renderCacheAsStore: CacheStore<string, NodeCacheMetadata> = {
  get(key: string): CacheLookupResult<NodeCacheMetadata> {
    const entry = renderCacheStore.get(key);
    if (entry) return { status: 'hit', value: entry };
    return { status: 'miss' };
  },

  set(entry: CacheEntry<string, NodeCacheMetadata>): void {
    renderCacheStore.set(entry.value);
  },

  delete(key: string): boolean {
    // RenderCacheStore uses a private Map — access internal entries for
    // single-key removal. The public API only exposes subtree and full
    // invalidation, so the CacheStore protocol bridges to the internal Map.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const store = renderCacheStore as unknown as { entries: Map<string, NodeCacheMetadata> };
    if (store.entries && typeof store.entries.delete === 'function') {
      return store.entries.delete(key);
    }
    return false;
  },

  has(key: string): boolean {
    return renderCacheStore.has(key);
  },

  clear(): void {
    renderCacheStore.invalidateAll();
  },

  size(): number {
    // RenderCacheStore doesn't expose size — access internal Map
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const store = renderCacheStore as unknown as { entries: Map<string, NodeCacheMetadata> };
    return store.entries?.size ?? 0;
  },
};
