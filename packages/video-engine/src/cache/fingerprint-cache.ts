import type { SceneComposition } from 'shared';
import { nodeFingerprint, graphFingerprint } from '../runtime/fingerprint-runtime';
import {
  createResolutionTrace,
  getNextResolutionSource,
  recordResolutionAttempt,
  isResolutionComplete,
  type ResolutionPolicy,
  type ResolutionTrace,
} from 'memory-fabric';

/**
 * In-memory fingerprint cache.
 * Stores computed fingerprints for nodes and graphs to avoid
 * recomputing them when nothing has changed.
 */
class FingerprintStore {
  private nodeCache = new Map<string, string>();
  private graphCache = new Map<string, string>();

  getNodeFingerprint(nodeId: string): string | undefined {
    return this.nodeCache.get(nodeId);
  }

  setNodeFingerprint(nodeId: string, fingerprint: string): void {
    this.nodeCache.set(nodeId, fingerprint);
  }

  getGraphFingerprint(compositionId: string): string | undefined {
    return this.graphCache.get(compositionId);
  }

  setGraphFingerprint(compositionId: string, fingerprint: string): void {
    this.graphCache.set(compositionId, fingerprint);
  }

  invalidateNode(nodeId: string): void {
    this.nodeCache.delete(nodeId);
  }

  invalidateAll(): void {
    this.nodeCache.clear();
    this.graphCache.clear();
  }
}

export const fingerprintStore = new FingerprintStore();

/**
 * Resolution policy for fingerprint materialization:
 * try cache first, fall back to computing from the composition.
 */
const FINGERPRINT_POLICY: ResolutionPolicy = {
  sourcePreference: ['cache', 'source'],
  allowStale: false,
  allowFallback: true,
};

/**
 * Runs a cache→source resolution using the memory-fabric state machine.
 *
 * `tryCache` is called first. If it returns a value, resolution completes
 * as a cache 'hit'. If it returns undefined, the machine falls through to
 * the 'source' resolver (`computeSource`) which MUST return a value.
 *
 * The resolution trace is discarded after use — this is an internal
 * orchestration helper, not an observable side-effect.
 */
function resolveFromCache<T>(
  tryCache: () => T | undefined,
  computeSource: () => T,
  setCache: (value: T) => void,
): T {
  let trace: ResolutionTrace = createResolutionTrace(FINGERPRINT_POLICY);

  while (!isResolutionComplete(trace)) {
    const source = getNextResolutionSource(FINGERPRINT_POLICY, trace);
    if (!source) break;

    if (source === 'cache') {
      const cached = tryCache();
      if (cached !== undefined) {
        trace = recordResolutionAttempt(FINGERPRINT_POLICY, trace, {
          source: 'cache',
          status: 'hit',
        });
        return cached;
      }
      trace = recordResolutionAttempt(FINGERPRINT_POLICY, trace, {
        source: 'cache',
        status: 'miss',
      });
    } else if (source === 'source') {
      const computed = computeSource();
      setCache(computed);
      trace = recordResolutionAttempt(FINGERPRINT_POLICY, trace, {
        source: 'source',
        status: 'hit',
      });
      return computed;
    }
  }

  // Should never reach here — source resolver always succeeds.
  // But if it does, fall through to a direct compute for safety.
  const fallback = computeSource();
  setCache(fallback);
  return fallback;
}

/**
 * Returns the cached node fingerprint, or computes and caches it.
 *
 * Internally uses memory-fabric's resolution state machine to orchestrate
 * the cache→source fallback. Public API is unchanged.
 */
export function getCachedNodeFingerprint(
  composition: SceneComposition,
  nodeId: string,
): string {
  return resolveFromCache(
    () => fingerprintStore.getNodeFingerprint(nodeId),
    () => {
      const nodes = composition.nodes as Record<string, import('shared').CompositionNode>;
      const node = nodes[nodeId];
      if (!node) {
        throw new Error(`Node ${nodeId} not found in composition`);
      }
      return nodeFingerprint(node, nodes);
    },
    (fp) => fingerprintStore.setNodeFingerprint(nodeId, fp),
  );
}

/**
 * Returns the cached graph fingerprint, or computes and caches it.
 *
 * Internally uses memory-fabric's resolution state machine to orchestrate
 * the cache→source fallback. Public API is unchanged.
 */
export function getCachedGraphFingerprint(
  composition: SceneComposition,
): string {
  return resolveFromCache(
    () => fingerprintStore.getGraphFingerprint(composition.id),
    () => graphFingerprint(composition),
    (fp) => fingerprintStore.setGraphFingerprint(composition.id, fp),
  );
}

/**
 * Checks if a composition's stored fingerprint matches the computed one.
 * If the cache is coherent, returns true. Otherwise invalidates the cache
 * and returns false.
 */
export function verifyAndRefreshCache(
  composition: SceneComposition,
): boolean {
  const computed = getCachedGraphFingerprint(composition);
  const stored = composition.fingerprint.graphHash;

  if (computed !== stored) {
    fingerprintStore.invalidateAll();
    return false;
  }

  return true;
}
