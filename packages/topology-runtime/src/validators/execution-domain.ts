import type { ExecutionDomain, ShardKey } from '../contracts/execution-domain';

const ED_PREFIX = 'ed_';
const SK_PREFIX = 'sk_';

export function createExecutionDomain(value: string): ExecutionDomain {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error('ExecutionDomain value must be a non-empty string');
  }
  return `${ED_PREFIX}${value}` as ExecutionDomain;
}

export function createShardKey(value: string): ShardKey {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error('ShardKey value must be a non-empty string');
  }
  return `${SK_PREFIX}${value}` as ShardKey;
}

export function isExecutionDomain(value: unknown): value is ExecutionDomain {
  return typeof value === 'string' && value.startsWith(ED_PREFIX) && value.length > ED_PREFIX.length;
}

export function isShardKey(value: unknown): value is ShardKey {
  return typeof value === 'string' && value.startsWith(SK_PREFIX) && value.length > SK_PREFIX.length;
}
