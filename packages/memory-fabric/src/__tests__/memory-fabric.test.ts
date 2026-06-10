import { describe, it, expect } from 'vitest';
import {
  createSnapshotRef,
  createReplayRef,
  createCacheRef,
  createSourceRef,
  isSnapshotRef,
  isReplayRef,
  isCacheRef,
  isSourceRef,
  isMaterializationHit,
  isMaterializationFailure,
  isMaterializationStale,
  validateMaterializationRequest,
  validateMaterializationResult,
  resolveSourcePreference,
  canFallback,
  defaultSourcePreference,
  RESOLUTION_POLICY_DEFAULT,
  SOURCE_KINDS,
  type CacheRef,
  type MaterializationRequest,
  type MaterializationResult,
  type ResolutionPolicy,
} from '../index';

// ═══════════════════════════════════════════════════════════════
// Branded Refs
// ═══════════════════════════════════════════════════════════════

describe('SnapshotRef', () => {
  it('creates a valid SnapshotRef', () => {
    const r = createSnapshotRef('snap-1');
    expect(r).toBe('sn_snap-1');
    expect(isSnapshotRef(r)).toBe(true);
  });

  it('throws on empty', () => {
    expect(() => createSnapshotRef('')).toThrow();
  });

  it('rejects invalid via type guard', () => {
    expect(isSnapshotRef('')).toBe(false);
    expect(isSnapshotRef('sn_')).toBe(false);
    expect(isSnapshotRef(null)).toBe(false);
  });
});

describe('ReplayRef', () => {
  it('creates and validates', () => {
    const r = createReplayRef('r-1');
    expect(isReplayRef(r)).toBe(true);
  });

  it('throws on empty', () => {
    expect(() => createReplayRef('')).toThrow();
  });
});

describe('CacheRef', () => {
  it('creates and validates', () => {
    const r = createCacheRef('c-1');
    expect(isCacheRef(r)).toBe(true);
  });

  it('throws on empty', () => {
    expect(() => createCacheRef('')).toThrow();
  });
});

describe('SourceRef', () => {
  it('creates and validates', () => {
    const r = createSourceRef('db-primary');
    expect(isSourceRef(r)).toBe(true);
  });

  it('throws on empty', () => {
    expect(() => createSourceRef('')).toThrow();
  });
});

// ═══════════════════════════════════════════════════════════════
// MaterializationRequest validation
// ═══════════════════════════════════════════════════════════════

describe('validateMaterializationRequest', () => {
  it('accepts a minimal valid request', () => {
    const req: MaterializationRequest = { targetKey: 'key-1' };
    expect(validateMaterializationRequest(req).ok).toBe(true);
  });

  it('accepts a complete request', () => {
    const req: MaterializationRequest = {
      targetKey: 'k',
      acceptableSources: ['cache', 'source'],
      consistency: 'strong',
      freshnessMs: 5000,
      tenantKey: 'tenant-1',
    };
    expect(validateMaterializationRequest(req).ok).toBe(true);
  });

  it('rejects empty targetKey', () => {
    const r = validateMaterializationRequest({ targetKey: '' });
    expect(r.ok).toBe(false);
  });

  it('rejects empty acceptableSources', () => {
    const r = validateMaterializationRequest({ targetKey: 'k', acceptableSources: [] });
    expect(r.ok).toBe(false);
  });

  it('rejects invalid source kind in acceptableSources', () => {
    const r = validateMaterializationRequest({ targetKey: 'k', acceptableSources: ['database' as 'cache'] });
    expect(r.ok).toBe(false);
  });

  it('rejects invalid consistency', () => {
    const r = validateMaterializationRequest({ targetKey: 'k', consistency: 'linearizable' as 'strong' });
    expect(r.ok).toBe(false);
  });

  it('rejects negative freshnessMs', () => {
    const r = validateMaterializationRequest({ targetKey: 'k', freshnessMs: -1 });
    expect(r.ok).toBe(false);
  });

  it('rejects empty tenantKey', () => {
    const r = validateMaterializationRequest({ targetKey: 'k', tenantKey: '' });
    expect(r.ok).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// MaterializationResult validation
// ═══════════════════════════════════════════════════════════════

describe('validateMaterializationResult', () => {
  it('accepts a cache hit', () => {
    const result: MaterializationResult = {
      status: 'hit',
      resolvedSourceKind: 'cache',
      ref: createCacheRef('c-1'),
    };
    expect(validateMaterializationResult(result).ok).toBe(true);
  });

  it('accepts a snapshot miss', () => {
    const result: MaterializationResult = {
      status: 'miss',
      resolvedSourceKind: 'snapshot',
      ref: createSnapshotRef('s-1'),
    };
    expect(validateMaterializationResult(result).ok).toBe(true);
  });

  it('accepts a source stale result', () => {
    const result: MaterializationResult = {
      status: 'stale',
      resolvedSourceKind: 'source',
      ref: createSourceRef('db-1'),
    };
    expect(validateMaterializationResult(result).ok).toBe(true);
  });

  it('accepts a failed replay with diagnostics', () => {
    const result: MaterializationResult = {
      status: 'failed',
      resolvedSourceKind: 'replay',
      ref: createReplayRef('rp-1'),
      diagnostics: 'Replay log truncated',
    };
    expect(validateMaterializationResult(result).ok).toBe(true);
  });

  it('rejects mismatched ref and source kind', () => {
    const result: MaterializationResult = {
      status: 'hit',
      resolvedSourceKind: 'cache',
      ref: createSnapshotRef('wrong') as unknown as CacheRef,
    };
    const r = validateMaterializationResult(result);
    expect(r.ok).toBe(false);
  });

  it('rejects invalid status', () => {
    const result = { status: 'partial', resolvedSourceKind: 'cache', ref: createCacheRef('c') } as unknown as MaterializationResult;
    expect(validateMaterializationResult(result).ok).toBe(false);
  });

  it('rejects empty diagnostics', () => {
    const result: MaterializationResult = {
      status: 'hit',
      resolvedSourceKind: 'source',
      ref: createSourceRef('db'),
      diagnostics: '',
    };
    expect(validateMaterializationResult(result).ok).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// Resolution policy
// ═══════════════════════════════════════════════════════════════

describe('resolveSourcePreference', () => {
  it('returns a copy of the policy source preference', () => {
    const policy: ResolutionPolicy = { sourcePreference: ['replay', 'source'], allowStale: false, allowFallback: true };
    const prefs = resolveSourcePreference(policy);
    expect(prefs).toEqual(['replay', 'source']);
  });
});

describe('canFallback', () => {
  const policy: ResolutionPolicy = { sourcePreference: ['cache', 'snapshot', 'replay', 'source'], allowStale: false, allowFallback: true };

  it('allows fallback from cache to snapshot', () => {
    expect(canFallback(policy, 'cache', 'snapshot')).toBe(true);
  });

  it('allows fallback from cache to source (skip ahead)', () => {
    expect(canFallback(policy, 'cache', 'source')).toBe(true);
  });

  it('blocks fallback from source to cache (wrong direction)', () => {
    expect(canFallback(policy, 'source', 'cache')).toBe(false);
  });

  it('blocks fallback when allowFallback is false', () => {
    const strictPolicy: ResolutionPolicy = { ...policy, allowFallback: false };
    expect(canFallback(strictPolicy, 'cache', 'snapshot')).toBe(false);
  });

  it('returns false when from and to are the same', () => {
    expect(canFallback(policy, 'cache', 'cache')).toBe(false);
  });

  it('returns false when source kind not in preference', () => {
    // cast needed — TypeScript prevents this at compile time
    expect(canFallback(policy, 'unknown' as 'cache', 'source')).toBe(false);
  });

  it('allows fallback with custom order', () => {
    const custom: ResolutionPolicy = { sourcePreference: ['source', 'snapshot', 'cache', 'replay'], allowStale: true, allowFallback: true };
    expect(canFallback(custom, 'source', 'snapshot')).toBe(true);
  });
});

describe('defaultSourcePreference', () => {
  it('returns cache → snapshot → replay → source', () => {
    expect(defaultSourcePreference()).toEqual(['cache', 'snapshot', 'replay', 'source']);
  });
});

describe('RESOLUTION_POLICY_DEFAULT', () => {
  it('has expected defaults', () => {
    expect(RESOLUTION_POLICY_DEFAULT.sourcePreference).toEqual(['cache', 'snapshot', 'replay', 'source']);
    expect(RESOLUTION_POLICY_DEFAULT.allowStale).toBe(false);
    expect(RESOLUTION_POLICY_DEFAULT.allowFallback).toBe(true);
  });
});

describe('SOURCE_KINDS', () => {
  it('has four values in correct order', () => {
    expect(SOURCE_KINDS).toEqual(['cache', 'snapshot', 'replay', 'source']);
  });
});

// ═══════════════════════════════════════════════════════════════
// Result classifiers
// ═══════════════════════════════════════════════════════════════

describe('isMaterializationHit', () => {
  it('returns true for status hit', () => {
    const r: MaterializationResult = { status: 'hit', resolvedSourceKind: 'cache', ref: createCacheRef('c') };
    expect(isMaterializationHit(r)).toBe(true);
  });

  it('returns false for miss', () => {
    const r: MaterializationResult = { status: 'miss', resolvedSourceKind: 'source', ref: createSourceRef('db') };
    expect(isMaterializationHit(r)).toBe(false);
  });

  it('returns false for stale', () => {
    const r: MaterializationResult = { status: 'stale', resolvedSourceKind: 'cache', ref: createCacheRef('c') };
    expect(isMaterializationHit(r)).toBe(false);
  });

  it('returns false for failed', () => {
    const r: MaterializationResult = { status: 'failed', resolvedSourceKind: 'replay', ref: createReplayRef('r') };
    expect(isMaterializationHit(r)).toBe(false);
  });
});

describe('isMaterializationFailure', () => {
  it('returns true for miss', () => {
    const r: MaterializationResult = { status: 'miss', resolvedSourceKind: 'source', ref: createSourceRef('db') };
    expect(isMaterializationFailure(r)).toBe(true);
  });

  it('returns true for failed', () => {
    const r: MaterializationResult = { status: 'failed', resolvedSourceKind: 'replay', ref: createReplayRef('r') };
    expect(isMaterializationFailure(r)).toBe(true);
  });

  it('returns false for hit', () => {
    const r: MaterializationResult = { status: 'hit', resolvedSourceKind: 'cache', ref: createCacheRef('c') };
    expect(isMaterializationFailure(r)).toBe(false);
  });

  it('returns false for stale', () => {
    const r: MaterializationResult = { status: 'stale', resolvedSourceKind: 'snapshot', ref: createSnapshotRef('s') };
    expect(isMaterializationFailure(r)).toBe(false);
  });
});

describe('isMaterializationStale', () => {
  it('returns true for stale', () => {
    const r: MaterializationResult = { status: 'stale', resolvedSourceKind: 'cache', ref: createCacheRef('c') };
    expect(isMaterializationStale(r)).toBe(true);
  });

  it('returns false for hit', () => {
    const r: MaterializationResult = { status: 'hit', resolvedSourceKind: 'cache', ref: createCacheRef('c') };
    expect(isMaterializationStale(r)).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// Resolution state machine
// ═══════════════════════════════════════════════════════════════

import {
  createResolutionTrace,
  getNextResolutionSource,
  recordResolutionAttempt,
  isResolutionComplete,
  validateResolutionTrace,
  type ResolutionTrace,
  type ResolutionAttempt,
} from '../index';

const DEFAULT_POLICY: ResolutionPolicy = {
  sourcePreference: ['cache', 'snapshot', 'replay', 'source'],
  allowStale: false,
  allowFallback: true,
};

const STRICT_POLICY: ResolutionPolicy = {
  sourcePreference: ['cache', 'snapshot', 'replay', 'source'],
  allowStale: false,
  allowFallback: false,
};

const STALE_OK_POLICY: ResolutionPolicy = {
  sourcePreference: ['cache', 'snapshot', 'replay', 'source'],
  allowStale: true,
  allowFallback: true,
};

describe('createResolutionTrace', () => {
  it('creates a pending trace with empty attempts', () => {
    const trace = createResolutionTrace(DEFAULT_POLICY);
    expect(trace.state).toBe('pending');
    expect(trace.attempts).toEqual([]);
    expect(trace.resolvedSource).toBeUndefined();
  });
});

describe('getNextResolutionSource', () => {
  it('returns first source for a fresh trace', () => {
    const trace = createResolutionTrace(DEFAULT_POLICY);
    expect(getNextResolutionSource(DEFAULT_POLICY, trace)).toBe('cache');
  });

  it('returns undefined for resolved trace', () => {
    const trace: ResolutionTrace = { state: 'resolved', attempts: [], resolvedSource: 'cache' };
    expect(getNextResolutionSource(DEFAULT_POLICY, trace)).toBeUndefined();
  });

  it('returns undefined for exhausted trace', () => {
    const trace: ResolutionTrace = { state: 'exhausted', attempts: [] };
    expect(getNextResolutionSource(DEFAULT_POLICY, trace)).toBeUndefined();
  });

  it('returns undefined for failed trace', () => {
    const trace: ResolutionTrace = { state: 'failed', attempts: [] };
    expect(getNextResolutionSource(DEFAULT_POLICY, trace)).toBeUndefined();
  });

  it('skips already-attempted sources', () => {
    const trace: ResolutionTrace = {
      state: 'resolving',
      attempts: [{ source: 'cache', status: 'miss' }],
    };
    expect(getNextResolutionSource(DEFAULT_POLICY, trace)).toBe('snapshot');
  });

  it('returns undefined when all sources attempted', () => {
    const trace: ResolutionTrace = {
      state: 'resolving',
      attempts: [
        { source: 'cache', status: 'miss' },
        { source: 'snapshot', status: 'miss' },
        { source: 'replay', status: 'miss' },
        { source: 'source', status: 'miss' },
      ],
    };
    expect(getNextResolutionSource(DEFAULT_POLICY, trace)).toBeUndefined();
  });
});

describe('recordResolutionAttempt', () => {
  it('resolves on cache hit', () => {
    const trace = createResolutionTrace(DEFAULT_POLICY);
    const attempt: ResolutionAttempt = { source: 'cache', status: 'hit' };
    const next = recordResolutionAttempt(DEFAULT_POLICY, trace, attempt);
    expect(next.state).toBe('resolved');
    expect(next.resolvedSource).toBe('cache');
    expect(next.attempts).toHaveLength(1);
    expect(isResolutionComplete(next)).toBe(true);
  });

  it('advances to snapshot on cache miss with fallback', () => {
    const trace = createResolutionTrace(DEFAULT_POLICY);
    const a1 = recordResolutionAttempt(DEFAULT_POLICY, trace, { source: 'cache', status: 'miss' });
    expect(a1.state).toBe('resolving');
    expect(getNextResolutionSource(DEFAULT_POLICY, a1)).toBe('snapshot');
  });

  it('exhausts on cache miss without fallback', () => {
    const trace = createResolutionTrace(STRICT_POLICY);
    const next = recordResolutionAttempt(STRICT_POLICY, trace, { source: 'cache', status: 'miss' });
    expect(next.state).toBe('exhausted');
  });

  it('fails on source failure without fallback', () => {
    const trace = createResolutionTrace(STRICT_POLICY);
    const next = recordResolutionAttempt(STRICT_POLICY, trace, { source: 'cache', status: 'failed' });
    expect(next.state).toBe('failed');
  });

  it('advances on source failure with fallback', () => {
    const trace = createResolutionTrace(DEFAULT_POLICY);
    const next = recordResolutionAttempt(DEFAULT_POLICY, trace, { source: 'cache', status: 'failed' });
    expect(next.state).toBe('resolving');
    expect(getNextResolutionSource(DEFAULT_POLICY, next)).toBe('snapshot');
  });

  it('resolves on stale when stale is allowed', () => {
    const trace = createResolutionTrace(STALE_OK_POLICY);
    const next = recordResolutionAttempt(STALE_OK_POLICY, trace, { source: 'cache', status: 'stale' });
    expect(next.state).toBe('resolved');
    expect(next.resolvedSource).toBe('cache');
  });

  it('advances on stale when stale is not allowed', () => {
    const trace = createResolutionTrace(DEFAULT_POLICY); // allowStale=false
    const next = recordResolutionAttempt(DEFAULT_POLICY, trace, { source: 'cache', status: 'stale' });
    expect(next.state).toBe('resolving');
    expect(getNextResolutionSource(DEFAULT_POLICY, next)).toBe('snapshot');
  });

  it('exhausts after all sources miss', () => {
    let trace = createResolutionTrace(DEFAULT_POLICY);
    const sources = ['cache', 'snapshot', 'replay', 'source'] as const;
    for (const src of sources) {
      trace = recordResolutionAttempt(DEFAULT_POLICY, trace, { source: src, status: 'miss' });
    }
    expect(trace.state).toBe('exhausted');
    expect(trace.attempts).toHaveLength(4);
    expect(isResolutionComplete(trace)).toBe(true);
  });

  it('throws on duplicate source attempt', () => {
    const trace = createResolutionTrace(DEFAULT_POLICY);
    const t1 = recordResolutionAttempt(DEFAULT_POLICY, trace, { source: 'cache', status: 'miss' });
    expect(() => recordResolutionAttempt(DEFAULT_POLICY, t1, { source: 'cache', status: 'hit' })).toThrow('already been attempted');
  });

  it('snapshot hit after cache miss resolves correctly', () => {
    const trace = createResolutionTrace(DEFAULT_POLICY);
    const t1 = recordResolutionAttempt(DEFAULT_POLICY, trace, { source: 'cache', status: 'miss' });
    const t2 = recordResolutionAttempt(DEFAULT_POLICY, t1, { source: 'snapshot', status: 'hit' });
    expect(t2.state).toBe('resolved');
    expect(t2.resolvedSource).toBe('snapshot');
    expect(t2.attempts).toHaveLength(2);
  });

  it('immutable — original trace is unchanged', () => {
    const trace = createResolutionTrace(DEFAULT_POLICY);
    const next = recordResolutionAttempt(DEFAULT_POLICY, trace, { source: 'cache', status: 'hit' });
    expect(trace.state).toBe('pending');
    expect(trace.attempts).toHaveLength(0);
    expect(next.state).toBe('resolved');
  });

  it('works with custom source ordering', () => {
    const custom: ResolutionPolicy = {
      sourcePreference: ['source', 'cache'],
      allowStale: false,
      allowFallback: true,
    };
    const trace = createResolutionTrace(custom);
    expect(getNextResolutionSource(custom, trace)).toBe('source');
    const t1 = recordResolutionAttempt(custom, trace, { source: 'source', status: 'miss' });
    expect(getNextResolutionSource(custom, t1)).toBe('cache');
  });
});

describe('validateResolutionTrace', () => {
  it('accepts a valid resolved trace', () => {
    const trace: ResolutionTrace = {
      state: 'resolved',
      attempts: [{ source: 'cache', status: 'hit' }],
      resolvedSource: 'cache',
    };
    expect(validateResolutionTrace(trace).ok).toBe(true);
  });

  it('rejects duplicate sources', () => {
    const trace: ResolutionTrace = {
      state: 'resolving',
      attempts: [
        { source: 'cache', status: 'miss' },
        { source: 'cache', status: 'hit' },
      ],
    };
    const r = validateResolutionTrace(trace);
    expect(r.ok).toBe(false);
  });

  it('rejects resolved without resolvedSource', () => {
    const trace: ResolutionTrace = { state: 'resolved', attempts: [{ source: 'cache', status: 'hit' }] };
    const r = validateResolutionTrace(trace);
    expect(r.ok).toBe(false);
  });

  it('rejects exhausted with resolvedSource set', () => {
    const trace: ResolutionTrace = { state: 'exhausted', attempts: [], resolvedSource: 'cache' };
    const r = validateResolutionTrace(trace);
    expect(r.ok).toBe(false);
  });

  it('rejects invalid state', () => {
    const trace = { state: 'unknown', attempts: [] } as unknown as ResolutionTrace;
    const r = validateResolutionTrace(trace);
    expect(r.ok).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// Cache store protocol
// ═══════════════════════════════════════════════════════════════

import {
  isCacheLookupHit,
  isCacheLookupMiss,
  isCacheLookupStale,
  toMaterializationResult,
  type CacheLookupResult,
  type CacheEntry,
  type CacheStore,
} from '../index';

describe('CacheLookupResult', () => {
  it('isCacheLookupHit returns true for hit', () => {
    const r: CacheLookupResult<string> = { status: 'hit', value: 'hello' };
    expect(isCacheLookupHit(r)).toBe(true);
    expect(isCacheLookupMiss(r)).toBe(false);
    expect(isCacheLookupStale(r)).toBe(false);
  });

  it('isCacheLookupMiss returns true for miss', () => {
    const r: CacheLookupResult<string> = { status: 'miss' };
    expect(isCacheLookupMiss(r)).toBe(true);
    expect(isCacheLookupHit(r)).toBe(false);
  });

  it('isCacheLookupStale returns true for stale', () => {
    const r: CacheLookupResult<string> = { status: 'stale', value: 'old' };
    expect(isCacheLookupStale(r)).toBe(true);
    expect(isCacheLookupHit(r)).toBe(false);
  });

  it('miss result has no value', () => {
    const r: CacheLookupResult<number> = { status: 'miss' };
    expect(r.value).toBeUndefined();
  });

  it('hit result carries value', () => {
    const r: CacheLookupResult<number> = { status: 'hit', value: 42 };
    expect(r.value).toBe(42);
  });
});

describe('toMaterializationResult', () => {
  it('converts cache hit to materialization hit', () => {
    const r: CacheLookupResult<string> = { status: 'hit', value: 'data' };
    const mr = toMaterializationResult(r, createCacheRef, 'key-1');
    expect(mr.status).toBe('hit');
    expect(mr.resolvedSourceKind).toBe('cache');
    expect(isCacheRef(mr.ref)).toBe(true);
  });

  it('converts cache miss to materialization miss', () => {
    const r: CacheLookupResult<string> = { status: 'miss' };
    const mr = toMaterializationResult(r, createCacheRef, 'key-1');
    expect(mr.status).toBe('miss');
  });

  it('converts cache stale to materialization stale', () => {
    const r: CacheLookupResult<string> = { status: 'stale', value: 'old', diagnostics: ['expired'] };
    const mr = toMaterializationResult(r, createCacheRef, 'key-1');
    expect(mr.status).toBe('stale');
    expect(mr.diagnostics).toBe('expired');
  });
});

describe('CacheStore contract (reference implementation)', () => {
  class ReferenceCacheStore implements CacheStore<string, number> {
    private readonly map = new Map<string, { value: number; stale: boolean }>();

    get(key: string): CacheLookupResult<number> {
      const entry = this.map.get(key);
      if (!entry) return { status: 'miss' };
      if (entry.stale) return { status: 'stale', value: entry.value };
      return { status: 'hit', value: entry.value };
    }

    set(entry: CacheEntry<string, number>): void {
      this.map.set(entry.key, { value: entry.value, stale: false });
    }

    delete(key: string): boolean {
      return this.map.delete(key);
    }

    has(key: string): boolean {
      return this.map.has(key);
    }

    clear(): void {
      this.map.clear();
    }

    size(): number {
      return this.map.size;
    }

    markStale(key: string): void {
      const entry = this.map.get(key);
      if (entry) entry.stale = true;
    }
  }

  it('get returns miss for unknown key', () => {
    const store = new ReferenceCacheStore();
    expect(store.get('absent').status).toBe('miss');
  });

  it('set and get round-trip', () => {
    const store = new ReferenceCacheStore();
    store.set({ key: 'a', value: 1 });
    const result = store.get('a');
    expect(result.status).toBe('hit');
    expect(result.value).toBe(1);
  });

  it('has returns true after set', () => {
    const store = new ReferenceCacheStore();
    store.set({ key: 'a', value: 1 });
    expect(store.has('a')).toBe(true);
  });

  it('delete removes entry', () => {
    const store = new ReferenceCacheStore();
    store.set({ key: 'a', value: 1 });
    expect(store.delete('a')).toBe(true);
    expect(store.get('a').status).toBe('miss');
  });

  it('delete returns false for unknown key', () => {
    const store = new ReferenceCacheStore();
    expect(store.delete('x')).toBe(false);
  });

  it('clear removes all entries', () => {
    const store = new ReferenceCacheStore();
    store.set({ key: 'a', value: 1 });
    store.set({ key: 'b', value: 2 });
    store.clear();
    expect(store.size()).toBe(0);
    expect(store.get('a').status).toBe('miss');
  });

  it('size reflects entry count', () => {
    const store = new ReferenceCacheStore();
    expect(store.size()).toBe(0);
    store.set({ key: 'a', value: 1 });
    expect(store.size()).toBe(1);
  });

  it('get returns stale for stale entries', () => {
    const store = new ReferenceCacheStore();
    store.set({ key: 'a', value: 1 });
    store.markStale('a');
    const result = store.get('a');
    expect(result.status).toBe('stale');
    expect(result.value).toBe(1);
  });

  it('has returns true for stale entries', () => {
    const store = new ReferenceCacheStore();
    store.set({ key: 'a', value: 1 });
    store.markStale('a');
    expect(store.has('a')).toBe(true);
  });

  it('overwrites on duplicate key', () => {
    const store = new ReferenceCacheStore();
    store.set({ key: 'a', value: 1 });
    store.set({ key: 'a', value: 99 });
    expect(store.get('a').value).toBe(99);
    expect(store.size()).toBe(1);
  });
});

// ═══════════════════════════════════════════════════════════════
// Snapshot history protocol
// ═══════════════════════════════════════════════════════════════

import {
  createHistoryState,
  pushHistoryEntry,
  undoHistory,
  redoHistory,
  getCurrentHistoryEntry,
  canUndoHistory,
  canRedoHistory,
  historySize,
  validateHistoryState,
  HISTORY_POLICY_DEFAULT,
  type HistoryState,
  type HistoryEntry,
  type HistoryPolicy,
} from '../index';

function entry(id: string, seq: number, value: string): HistoryEntry<string> {
  return { id, sequence: seq, value };
}

describe('createHistoryState', () => {
  it('creates an empty state with cursor -1', () => {
    const state = createHistoryState<string>();
    expect(state.entries).toEqual([]);
    expect(state.cursor).toBe(-1);
    expect(historySize(state)).toBe(0);
  });
});

describe('pushHistoryEntry', () => {
  it('adds first entry and sets cursor to 0', () => {
    let state = createHistoryState<string>();
    state = pushHistoryEntry(state, entry('a', 0, 'first'), HISTORY_POLICY_DEFAULT);
    expect(state.entries).toHaveLength(1);
    expect(state.cursor).toBe(0);
    expect(getCurrentHistoryEntry(state)?.value).toBe('first');
  });

  it('appends multiple entries', () => {
    let state = createHistoryState<string>();
    state = pushHistoryEntry(state, entry('a', 0, 'A'), HISTORY_POLICY_DEFAULT);
    state = pushHistoryEntry(state, entry('b', 1, 'B'), HISTORY_POLICY_DEFAULT);
    state = pushHistoryEntry(state, entry('c', 2, 'C'), HISTORY_POLICY_DEFAULT);
    expect(state.entries).toHaveLength(3);
    expect(state.cursor).toBe(2);
    expect(getCurrentHistoryEntry(state)?.value).toBe('C');
  });

  it('truncates future entries after undo then push', () => {
    let state = createHistoryState<string>();
    state = pushHistoryEntry(state, entry('a', 0, 'A'), HISTORY_POLICY_DEFAULT);
    state = pushHistoryEntry(state, entry('b', 1, 'B'), HISTORY_POLICY_DEFAULT);
    state = pushHistoryEntry(state, entry('c', 2, 'C'), HISTORY_POLICY_DEFAULT);

    // Undo to B
    state = undoHistory(state);
    expect(state.cursor).toBe(1);

    // Push new entry — should truncate C
    state = pushHistoryEntry(state, entry('d', 3, 'D'), HISTORY_POLICY_DEFAULT);
    expect(state.entries).toHaveLength(3); // A, B, D — C truncated
    expect(getCurrentHistoryEntry(state)?.value).toBe('D');
    expect(canRedoHistory(state)).toBe(false); // no future to redo
  });

  it('does not truncate future when policy says not to', () => {
    const policy: HistoryPolicy = { maxEntries: 50, truncateFutureOnPush: false };
    let state = createHistoryState<string>();
    state = pushHistoryEntry(state, entry('a', 0, 'A'), policy);
    state = pushHistoryEntry(state, entry('b', 1, 'B'), policy);
    state = undoHistory(state);
    state = pushHistoryEntry(state, entry('c', 2, 'C'), policy);
    // C is appended, B is still there (future not truncated)
    expect(state.entries).toHaveLength(3);
    expect(state.entries[2]!.value).toBe('C');
  });

  it('trims oldest entries when over max', () => {
    const policy: HistoryPolicy = { maxEntries: 3, truncateFutureOnPush: true };
    let state = createHistoryState<string>();
    state = pushHistoryEntry(state, entry('a', 0, 'A'), policy);
    state = pushHistoryEntry(state, entry('b', 1, 'B'), policy);
    state = pushHistoryEntry(state, entry('c', 2, 'C'), policy);
    state = pushHistoryEntry(state, entry('d', 3, 'D'), policy);
    expect(state.entries).toHaveLength(3);
    expect(state.entries[0]!.value).toBe('B'); // A trimmed
    expect(state.cursor).toBe(2);
  });

  it('immutable — original state is unchanged', () => {
    const state = createHistoryState<string>();
    const next = pushHistoryEntry(state, entry('a', 0, 'A'), HISTORY_POLICY_DEFAULT);
    expect(state.entries).toHaveLength(0);
    expect(next.entries).toHaveLength(1);
  });
});

describe('undoHistory / redoHistory', () => {
  it('undo moves cursor back', () => {
    let state = createHistoryState<string>();
    state = pushHistoryEntry(state, entry('a', 0, 'A'), HISTORY_POLICY_DEFAULT);
    state = pushHistoryEntry(state, entry('b', 1, 'B'), HISTORY_POLICY_DEFAULT);
    state = undoHistory(state);
    expect(state.cursor).toBe(0);
    expect(getCurrentHistoryEntry(state)?.value).toBe('A');
  });

  it('undo at lower boundary does nothing', () => {
    let state = createHistoryState<string>();
    state = pushHistoryEntry(state, entry('a', 0, 'A'), HISTORY_POLICY_DEFAULT);
    state = undoHistory(state); // cursor goes from 0 to -1? No — cursor <= 0 means no undo
    expect(state.cursor).toBe(0);
  });

  it('redo moves cursor forward', () => {
    let state = createHistoryState<string>();
    state = pushHistoryEntry(state, entry('a', 0, 'A'), HISTORY_POLICY_DEFAULT);
    state = pushHistoryEntry(state, entry('b', 1, 'B'), HISTORY_POLICY_DEFAULT);
    state = undoHistory(state);
    state = redoHistory(state);
    expect(state.cursor).toBe(1);
    expect(getCurrentHistoryEntry(state)?.value).toBe('B');
  });

  it('redo at upper boundary does nothing', () => {
    let state = createHistoryState<string>();
    state = pushHistoryEntry(state, entry('a', 0, 'A'), HISTORY_POLICY_DEFAULT);
    state = redoHistory(state);
    expect(state.cursor).toBe(0);
  });
});

describe('canUndoHistory / canRedoHistory', () => {
  it('returns false for empty history', () => {
    const state = createHistoryState<string>();
    expect(canUndoHistory(state)).toBe(false);
    expect(canRedoHistory(state)).toBe(false);
  });

  it('returns false for single entry', () => {
    let state = createHistoryState<string>();
    state = pushHistoryEntry(state, entry('a', 0, 'A'), HISTORY_POLICY_DEFAULT);
    expect(canUndoHistory(state)).toBe(false); // cursor at 0
    expect(canRedoHistory(state)).toBe(false);
  });

  it('returns true for undo after two entries', () => {
    let state = createHistoryState<string>();
    state = pushHistoryEntry(state, entry('a', 0, 'A'), HISTORY_POLICY_DEFAULT);
    state = pushHistoryEntry(state, entry('b', 1, 'B'), HISTORY_POLICY_DEFAULT);
    expect(canUndoHistory(state)).toBe(true);
    expect(canRedoHistory(state)).toBe(false);
  });

  it('returns true for redo after undo', () => {
    let state = createHistoryState<string>();
    state = pushHistoryEntry(state, entry('a', 0, 'A'), HISTORY_POLICY_DEFAULT);
    state = pushHistoryEntry(state, entry('b', 1, 'B'), HISTORY_POLICY_DEFAULT);
    state = undoHistory(state);
    expect(canRedoHistory(state)).toBe(true);
  });
});

describe('validateHistoryState', () => {
  it('accepts valid state', () => {
    let state = createHistoryState<string>();
    state = pushHistoryEntry(state, entry('a', 0, 'A'), HISTORY_POLICY_DEFAULT);
    expect(validateHistoryState(state).ok).toBe(true);
  });

  it('accepts empty state with cursor -1', () => {
    expect(validateHistoryState(createHistoryState<string>()).ok).toBe(true);
  });

  it('rejects cursor out of range', () => {
    const state: HistoryState<string> = { entries: [{ id: 'a', sequence: 0, value: 'A' }], cursor: 5 };
    const r = validateHistoryState(state);
    expect(r.ok).toBe(false);
  });

  it('rejects empty state with non-negative cursor', () => {
    const state: HistoryState<string> = { entries: [], cursor: 0 };
    expect(validateHistoryState(state).ok).toBe(false);
  });

  it('rejects entry with empty id', () => {
    const state: HistoryState<string> = { entries: [{ id: '', sequence: 0, value: 'A' }], cursor: 0 };
    expect(validateHistoryState(state).ok).toBe(false);
  });

  it('rejects entry with negative sequence', () => {
    const state: HistoryState<string> = { entries: [{ id: 'a', sequence: -1, value: 'A' }], cursor: 0 };
    expect(validateHistoryState(state).ok).toBe(false);
  });
});
