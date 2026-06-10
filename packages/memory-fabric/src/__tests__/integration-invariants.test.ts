/**
 * Subsystem integration invariant tests.
 *
 * Verifies that memory-fabric contracts compose correctly across
 * subsystems (resolution + cache + materialization) using patterns
 * that mirror real consumer adapters (e.g. video-engine fingerprint
 * cache policy shape). All imports are from memory-fabric only.
 */
import { describe, it, expect } from 'vitest';
import {
  createResolutionTrace,
  getNextResolutionSource,
  recordResolutionAttempt,
  isResolutionComplete,
  isMaterializationHit,
  toMaterializationResult,
  createCacheRef,
  type ResolutionPolicy,
  type SourceKind,
} from '../index';

const FINGERPRINT_POLICY: ResolutionPolicy = {
  sourcePreference: ['cache', 'source'],
  allowStale: false,
  allowFallback: true,
};

describe('integration: fingerprint cache resolution', () => {
  it('cache hit completes without source access', () => {
    let trace = createResolutionTrace(FINGERPRINT_POLICY);
    expect(getNextResolutionSource(FINGERPRINT_POLICY, trace)).toBe('cache');

    trace = recordResolutionAttempt(FINGERPRINT_POLICY, trace, { source: 'cache', status: 'hit' });
    expect(trace.state).toBe('resolved');
    expect(isResolutionComplete(trace)).toBe(true);
    expect(trace.attempts).toHaveLength(1);
  });

  it('cache miss falls through to source', () => {
    let trace = createResolutionTrace(FINGERPRINT_POLICY);
    trace = recordResolutionAttempt(FINGERPRINT_POLICY, trace, { source: 'cache', status: 'miss' });
    expect(getNextResolutionSource(FINGERPRINT_POLICY, trace)).toBe('source');
  });

  it('no source attempted twice', () => {
    let trace = createResolutionTrace(FINGERPRINT_POLICY);
    trace = recordResolutionAttempt(FINGERPRINT_POLICY, trace, { source: 'cache', status: 'miss' });
    expect(() => recordResolutionAttempt(FINGERPRINT_POLICY, trace, { source: 'cache', status: 'hit' }))
      .toThrow('already been attempted');
  });

  it('source order follows policy', () => {
    const sources: SourceKind[] = [];
    let trace = createResolutionTrace(FINGERPRINT_POLICY);
    while (!isResolutionComplete(trace)) {
      const src = getNextResolutionSource(FINGERPRINT_POLICY, trace);
      if (!src) break;
      sources.push(src);
      trace = recordResolutionAttempt(FINGERPRINT_POLICY, trace, {
        source: src,
        status: src === 'source' ? 'hit' : 'miss',
      });
    }
    expect(sources).toEqual(['cache', 'source']);
  });
});

describe('integration: cache store → materialization bridge', () => {
  it('cache hit converts to materialization hit', () => {
    const mr = toMaterializationResult({ status: 'hit', value: 'data' }, createCacheRef, 'k1');
    expect(mr.status).toBe('hit');
    expect(isMaterializationHit(mr)).toBe(true);
  });

  it('cache miss converts to materialization miss', () => {
    const mr = toMaterializationResult({ status: 'miss' }, createCacheRef, 'k2');
    expect(mr.status).toBe('miss');
    expect(isMaterializationHit(mr)).toBe(false);
  });
});
