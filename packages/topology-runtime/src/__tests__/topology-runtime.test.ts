import { describe, it, expect } from 'vitest';
import {
  createExecutionDomain,
  createShardKey,
  isExecutionDomain,
  isShardKey,
  validatePlacementIntent,
  validateTopologyRoute,
  validateResourceAffinity,
  isRouteWithinDomain,
  isPartitionedRoute,
  ROUTE_KINDS,
  RESOURCE_KINDS,
  AFFINITY_STRENGTHS,
  type ExecutionDomain,
  type PlacementIntent,
  type TopologyRoute,
  type ResourceAffinity,
} from '../index';

describe('ExecutionDomain', () => {
  it('creates a valid ExecutionDomain', () => {
    const d = createExecutionDomain('us-east-1');
    expect(d).toBe('ed_us-east-1');
    expect(isExecutionDomain(d)).toBe(true);
  });

  it('throws on empty value', () => {
    expect(() => createExecutionDomain('')).toThrow('ExecutionDomain value must be a non-empty string');
  });

  it('rejects invalid via type guard', () => {
    expect(isExecutionDomain('')).toBe(false);
    expect(isExecutionDomain('ed_')).toBe(false);
    expect(isExecutionDomain('other')).toBe(false);
    expect(isExecutionDomain(null)).toBe(false);
  });
});

describe('ShardKey', () => {
  it('creates a valid ShardKey', () => {
    const k = createShardKey('tenant-42');
    expect(k).toBe('sk_tenant-42');
    expect(isShardKey(k)).toBe(true);
  });

  it('throws on empty value', () => {
    expect(() => createShardKey('')).toThrow('ShardKey value must be a non-empty string');
  });

  it('rejects invalid via type guard', () => {
    expect(isShardKey('')).toBe(false);
    expect(isShardKey('sk_')).toBe(false);
    expect(isShardKey('ed_us-east')).toBe(false);
  });
});

describe('validateResourceAffinity', () => {
  it('accepts a valid required GPU affinity', () => {
    const a: ResourceAffinity = { resourceKind: 'gpu', strength: 'required', tags: ['nvidia-a100'] };
    expect(validateResourceAffinity(a).ok).toBe(true);
  });

  it('accepts a valid preferred CPU affinity without tags', () => {
    expect(validateResourceAffinity({ resourceKind: 'cpu', strength: 'preferred' }).ok).toBe(true);
  });

  it('rejects invalid resourceKind', () => {
    const r = validateResourceAffinity({ resourceKind: 'fpga' as 'cpu', strength: 'required' });
    expect(r.ok).toBe(false);
  });

  it('rejects invalid strength', () => {
    const r = validateResourceAffinity({ resourceKind: 'memory', strength: 'mandatory' as 'required' });
    expect(r.ok).toBe(false);
  });

  it('rejects empty tag string', () => {
    const r = validateResourceAffinity({ resourceKind: 'cpu', strength: 'preferred', tags: [''] });
    expect(r.ok).toBe(false);
  });
});

describe('validatePlacementIntent', () => {
  const domain = createExecutionDomain('worker-pool');

  it('accepts a minimal valid intent', () => {
    const intent: PlacementIntent = { targetDomain: domain };
    expect(validatePlacementIntent(intent).ok).toBe(true);
  });

  it('accepts a complete intent', () => {
    const intent: PlacementIntent = {
      targetDomain: domain,
      resourceAffinity: { resourceKind: 'gpu', strength: 'required', tags: ['h100'] },
      localityPreference: 'us-west-2',
      isolationTag: 'batch-5',
      priority: 10,
    };
    expect(validatePlacementIntent(intent).ok).toBe(true);
  });

  it('rejects invalid targetDomain', () => {
    const r = validatePlacementIntent({ targetDomain: '' as ExecutionDomain });
    expect(r.ok).toBe(false);
  });

  it('rejects empty localityPreference', () => {
    const r = validatePlacementIntent({ targetDomain: domain, localityPreference: '' });
    expect(r.ok).toBe(false);
  });

  it('rejects empty isolationTag', () => {
    const r = validatePlacementIntent({ targetDomain: domain, isolationTag: '' });
    expect(r.ok).toBe(false);
  });

  it('rejects negative priority', () => {
    const r = validatePlacementIntent({ targetDomain: domain, priority: -1 });
    expect(r.ok).toBe(false);
  });

  it('rejects non-integer priority', () => {
    const r = validatePlacementIntent({ targetDomain: domain, priority: 1.5 });
    expect(r.ok).toBe(false);
  });
});

describe('validateTopologyRoute', () => {
  const src = createExecutionDomain('src');
  const tgt = createExecutionDomain('tgt');
  const shard = createShardKey('shard-0');

  it('accepts a direct route', () => {
    const route: TopologyRoute = { sourceDomain: src, targetDomain: tgt, kind: 'direct' };
    expect(validateTopologyRoute(route).ok).toBe(true);
  });

  it('accepts a partitioned route with shardKey', () => {
    const route: TopologyRoute = { sourceDomain: src, targetDomain: tgt, kind: 'partitioned', shardKey: shard };
    expect(validateTopologyRoute(route).ok).toBe(true);
  });

  it('rejects partitioned route without shardKey', () => {
    const route: TopologyRoute = { sourceDomain: src, targetDomain: tgt, kind: 'partitioned' };
    const r = validateTopologyRoute(route);
    expect(r.ok).toBe(false);
  });

  it('rejects invalid route kind', () => {
    const route = { sourceDomain: src, targetDomain: tgt, kind: 'multicast' } as unknown as TopologyRoute;
    expect(validateTopologyRoute(route).ok).toBe(false);
  });

  it('rejects invalid sourceDomain', () => {
    const route: TopologyRoute = { sourceDomain: '' as ExecutionDomain, targetDomain: tgt, kind: 'direct' };
    expect(validateTopologyRoute(route).ok).toBe(false);
  });
});

describe('route helpers', () => {
  const d = createExecutionDomain('local');

  it('isRouteWithinDomain returns true for same domain', () => {
    const route: TopologyRoute = { sourceDomain: d, targetDomain: d, kind: 'direct' };
    expect(isRouteWithinDomain(route, d)).toBe(true);
  });

  it('isRouteWithinDomain returns false for different domain', () => {
    const route: TopologyRoute = { sourceDomain: d, targetDomain: createExecutionDomain('other'), kind: 'direct' };
    expect(isRouteWithinDomain(route, d)).toBe(false);
  });

  it('isPartitionedRoute returns true for partitioned', () => {
    const route: TopologyRoute = { sourceDomain: d, targetDomain: d, kind: 'partitioned', shardKey: createShardKey('k') };
    expect(isPartitionedRoute(route)).toBe(true);
  });

  it('isPartitionedRoute returns false for direct', () => {
    const route: TopologyRoute = { sourceDomain: d, targetDomain: d, kind: 'direct' };
    expect(isPartitionedRoute(route)).toBe(false);
  });
});

describe('constants', () => {
  it('ROUTE_KINDS has four values', () => {
    expect(ROUTE_KINDS).toEqual(['direct', 'fanout', 'broadcast', 'partitioned']);
  });

  it('RESOURCE_KINDS has five values', () => {
    expect(RESOURCE_KINDS).toEqual(['cpu', 'gpu', 'memory', 'disk', 'network']);
  });

  it('AFFINITY_STRENGTHS has two values', () => {
    expect(AFFINITY_STRENGTHS).toEqual(['preferred', 'required']);
  });
});
