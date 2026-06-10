import type { SnapshotRef, ReplayRef, CacheRef, SourceRef } from '../contracts/refs';

const SN_PREFIX = 'sn_';
const RP_PREFIX = 'rp_';
const CA_PREFIX = 'ca_';
const SR_PREFIX = 'sr_';

export function createSnapshotRef(value: string): SnapshotRef {
  assertNonEmpty(value, 'SnapshotRef');
  return `${SN_PREFIX}${value}` as SnapshotRef;
}

export function createReplayRef(value: string): ReplayRef {
  assertNonEmpty(value, 'ReplayRef');
  return `${RP_PREFIX}${value}` as ReplayRef;
}

export function createCacheRef(value: string): CacheRef {
  assertNonEmpty(value, 'CacheRef');
  return `${CA_PREFIX}${value}` as CacheRef;
}

export function createSourceRef(value: string): SourceRef {
  assertNonEmpty(value, 'SourceRef');
  return `${SR_PREFIX}${value}` as SourceRef;
}

function assertNonEmpty(value: string, label: string): void {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`${label} value must be a non-empty string`);
  }
}

export function isSnapshotRef(value: unknown): value is SnapshotRef {
  return typeof value === 'string' && value.startsWith(SN_PREFIX) && value.length > SN_PREFIX.length;
}

export function isReplayRef(value: unknown): value is ReplayRef {
  return typeof value === 'string' && value.startsWith(RP_PREFIX) && value.length > RP_PREFIX.length;
}

export function isCacheRef(value: unknown): value is CacheRef {
  return typeof value === 'string' && value.startsWith(CA_PREFIX) && value.length > CA_PREFIX.length;
}

export function isSourceRef(value: unknown): value is SourceRef {
  return typeof value === 'string' && value.startsWith(SR_PREFIX) && value.length > SR_PREFIX.length;
}
