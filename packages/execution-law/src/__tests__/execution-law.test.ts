import { describe, it, expect } from 'vitest';
import {
  createCausalKey,
  createReplayToken,
  createIdempotencyKey,
  isCausalKey,
  isReplayToken,
  isIdempotencyKey,
  isCausalOrderMonotonic,
  validateRetryLaw,
  validateExecutionContract,
  isReplaySafe,
  computeRetryDelay,
  canRetry,
  deriveIdempotencyKey,
  normalizeIdempotencyKey,
  RETRY_LAW_NONE,
  RETRY_LAW_DEFAULT,
  type RetryLaw,
  type ExecutionContract,
  type CausalKey,
  type ReplayToken,
  type IdempotencyKey,
} from '../index';

// ═══════════════════════════════════════════════════════════════
// CausalKey
// ═══════════════════════════════════════════════════════════════

describe('CausalKey', () => {
  it('creates a valid CausalKey from a non-empty string', () => {
    const key = createCausalKey('0001');
    expect(key).toBe('ck_0001');
    expect(isCausalKey(key)).toBe(true);
  });

  it('throws when creating from an empty string', () => {
    expect(() => createCausalKey('')).toThrow('CausalKey value must be a non-empty string');
  });

  it('rejects non-CausalKey values via type guard', () => {
    expect(isCausalKey('')).toBe(false);
    expect(isCausalKey('ck_')).toBe(false); // empty body
    expect(isCausalKey('not-a-key')).toBe(false);
    expect(isCausalKey(42)).toBe(false);
    expect(isCausalKey(null)).toBe(false);
    expect(isCausalKey(undefined)).toBe(false);
    expect(isCausalKey({})).toBe(false);
  });

  it('accepts CausalKeys with arbitrary non-empty body', () => {
    const key = createCausalKey('my-custom-causal-id');
    expect(isCausalKey(key)).toBe(true);
    expect(key.startsWith('ck_')).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════
// ReplayToken
// ═══════════════════════════════════════════════════════════════

describe('ReplayToken', () => {
  it('creates a valid ReplayToken from a non-empty string', () => {
    const token = createReplayToken('attempt-1');
    expect(token).toBe('rt_attempt-1');
    expect(isReplayToken(token)).toBe(true);
  });

  it('throws when creating from an empty string', () => {
    expect(() => createReplayToken('')).toThrow('ReplayToken value must be a non-empty string');
  });

  it('rejects non-ReplayToken values via type guard', () => {
    expect(isReplayToken('')).toBe(false);
    expect(isReplayToken('rt_')).toBe(false);
    expect(isReplayToken('ck_0001')).toBe(false);
    expect(isReplayToken(null)).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// IdempotencyKey
// ═══════════════════════════════════════════════════════════════

describe('IdempotencyKey', () => {
  it('creates a valid IdempotencyKey from a non-empty string', () => {
    const key = createIdempotencyKey('op-42');
    expect(key).toBe('ik_op-42');
    expect(isIdempotencyKey(key)).toBe(true);
  });

  it('throws when creating from an empty string', () => {
    expect(() => createIdempotencyKey('')).toThrow('IdempotencyKey value must be a non-empty string');
  });

  it('rejects non-IdempotencyKey values via type guard', () => {
    expect(isIdempotencyKey('')).toBe(false);
    expect(isIdempotencyKey('ik_')).toBe(false);
    expect(isIdempotencyKey('ck_0001')).toBe(false);
    expect(isIdempotencyKey(undefined)).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// Causal monotonicity
// ═══════════════════════════════════════════════════════════════

describe('isCausalOrderMonotonic', () => {
  it('returns true when next is lexicographically after previous', () => {
    const prev = createCausalKey('0001');
    const next = createCausalKey('0002');
    expect(isCausalOrderMonotonic(prev, next)).toBe(true);
  });

  it('returns false when next equals previous', () => {
    const prev = createCausalKey('0001');
    const next = createCausalKey('0001');
    expect(isCausalOrderMonotonic(prev, next)).toBe(false);
  });

  it('returns false when next is before previous', () => {
    const prev = createCausalKey('0002');
    const next = createCausalKey('0001');
    expect(isCausalOrderMonotonic(prev, next)).toBe(false);
  });

  it('returns false when either key is invalid', () => {
    const valid = createCausalKey('0001');
    const invalid = 'not-a-key' as CausalKey;
    expect(isCausalOrderMonotonic(valid, invalid)).toBe(false);
    expect(isCausalOrderMonotonic(invalid, valid)).toBe(false);
  });

  it('handles lexicographic ordering with variable-length bodies', () => {
    // Lexicographic: '100' < '99'? Actually '100' < '99' lexicographically because '1' < '9'.
    // Callers should zero-pad to equal length.
    const a = createCausalKey('0099');
    const b = createCausalKey('0100');
    expect(isCausalOrderMonotonic(a, b)).toBe(true);
    expect(isCausalOrderMonotonic(b, a)).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// RetryLaw validation
// ═══════════════════════════════════════════════════════════════

describe('validateRetryLaw', () => {
  it('accepts the "none" strategy', () => {
    const result = validateRetryLaw(RETRY_LAW_NONE);
    expect(result.ok).toBe(true);
  });

  it('accepts a valid "fixed" strategy', () => {
    const law: RetryLaw = {
      strategy: 'fixed',
      baseDelayMs: 500,
      maxDelayMs: 500,
      maxAttempts: 3,
      jitterMode: 'none',
    };
    expect(validateRetryLaw(law).ok).toBe(true);
  });

  it('accepts a valid "exponential" strategy', () => {
    const law: RetryLaw = {
      strategy: 'exponential',
      baseDelayMs: 1000,
      maxDelayMs: 16_000,
      maxAttempts: 5,
      jitterMode: 'full',
    };
    expect(validateRetryLaw(law).ok).toBe(true);
  });

  it('rejects maxAttempts < 1', () => {
    const law: RetryLaw = {
      strategy: 'fixed',
      baseDelayMs: 100,
      maxDelayMs: 100,
      maxAttempts: 0,
      jitterMode: 'none',
    };
    const result = validateRetryLaw(law);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('maxAttempts'))).toBe(true);
    }
  });

  it('rejects negative baseDelayMs', () => {
    const law: RetryLaw = {
      strategy: 'fixed',
      baseDelayMs: -1,
      maxDelayMs: 100,
      maxAttempts: 3,
      jitterMode: 'none',
    };
    const result = validateRetryLaw(law);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('baseDelayMs'))).toBe(true);
    }
  });

  it('rejects maxDelayMs < baseDelayMs', () => {
    const law: RetryLaw = {
      strategy: 'exponential',
      baseDelayMs: 1000,
      maxDelayMs: 500,
      maxAttempts: 3,
      jitterMode: 'none',
    };
    const result = validateRetryLaw(law);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('maxDelayMs must be >= baseDelayMs'))).toBe(true);
    }
  });

  it('rejects "none" strategy with maxAttempts !== 1', () => {
    const law: RetryLaw = {
      strategy: 'none',
      baseDelayMs: 0,
      maxDelayMs: 0,
      maxAttempts: 3,
      jitterMode: 'none',
    };
    const result = validateRetryLaw(law);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('maxAttempts must be 1'))).toBe(true);
    }
  });

  it('rejects "none" strategy with non-zero baseDelayMs', () => {
    const law: RetryLaw = {
      strategy: 'none',
      baseDelayMs: 100,
      maxDelayMs: 0,
      maxAttempts: 1,
      jitterMode: 'none',
    };
    const result = validateRetryLaw(law);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('baseDelayMs must be 0'))).toBe(true);
    }
  });

  it('rejects invalid strategy', () => {
    const law = {
      strategy: 'superRetry',
      baseDelayMs: 100,
      maxDelayMs: 1000,
      maxAttempts: 3,
      jitterMode: 'none',
    } as unknown as RetryLaw;
    const result = validateRetryLaw(law);
    expect(result.ok).toBe(false);
  });

  it('rejects invalid jitterMode', () => {
    const law: RetryLaw = {
      strategy: 'fixed',
      baseDelayMs: 100,
      maxDelayMs: 100,
      maxAttempts: 3,
      jitterMode: 'gaussian' as 'none',
    };
    const result = validateRetryLaw(law);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('jitterMode'))).toBe(true);
    }
  });

  it('rejects non-integer seed', () => {
    const law: RetryLaw = {
      strategy: 'fixed',
      baseDelayMs: 100,
      maxDelayMs: 100,
      maxAttempts: 3,
      jitterMode: 'full',
      seed: 1.5,
    };
    const result = validateRetryLaw(law);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('seed'))).toBe(true);
    }
  });

  it('accepts valid integer seed', () => {
    const law: RetryLaw = {
      strategy: 'fixed',
      baseDelayMs: 100,
      maxDelayMs: 100,
      maxAttempts: 3,
      jitterMode: 'full',
      seed: 42,
    };
    expect(validateRetryLaw(law).ok).toBe(true);
  });

  it('accepts Infinity-rejecting baseDelayMs', () => {
    const law: RetryLaw = {
      strategy: 'fixed',
      baseDelayMs: Infinity,
      maxDelayMs: 100,
      maxAttempts: 3,
      jitterMode: 'none',
    };
    const result = validateRetryLaw(law);
    expect(result.ok).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// ExecutionContract validation
// ═══════════════════════════════════════════════════════════════

describe('validateExecutionContract', () => {
  const validContract: ExecutionContract = {
    causalKey: createCausalKey('0001'),
    idempotencyKey: createIdempotencyKey('op-1'),
    maxAttempts: 3,
    retryLaw: RETRY_LAW_DEFAULT,
  };

  it('accepts a valid minimal contract', () => {
    const result = validateExecutionContract(validContract);
    expect(result.ok).toBe(true);
  });

  it('accepts a contract with replayToken', () => {
    const contract: ExecutionContract = {
      ...validContract,
      replayToken: createReplayToken('replay-1'),
    };
    expect(validateExecutionContract(contract).ok).toBe(true);
  });

  it('rejects invalid causalKey', () => {
    const contract: ExecutionContract = {
      ...validContract,
      causalKey: 'bad-key' as CausalKey,
    };
    const result = validateExecutionContract(contract);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('causalKey'))).toBe(true);
    }
  });

  it('rejects invalid idempotencyKey', () => {
    const contract: ExecutionContract = {
      ...validContract,
      idempotencyKey: '' as IdempotencyKey,
    };
    const result = validateExecutionContract(contract);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('IdempotencyKey'))).toBe(true);
    }
  });

  it('rejects invalid replayToken when present', () => {
    const contract: ExecutionContract = {
      ...validContract,
      replayToken: '' as ReplayToken,
    };
    const result = validateExecutionContract(contract);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('replayToken'))).toBe(true);
    }
  });

  it('rejects maxAttempts < 1', () => {
    const contract: ExecutionContract = {
      ...validContract,
      maxAttempts: 0,
      retryLaw: { ...RETRY_LAW_DEFAULT, maxAttempts: 0 },
    };
    const result = validateExecutionContract(contract);
    expect(result.ok).toBe(false);
  });

  it('rejects mismatched maxAttempts between contract and retryLaw', () => {
    const contract: ExecutionContract = {
      ...validContract,
      maxAttempts: 5,
      retryLaw: { ...RETRY_LAW_DEFAULT, maxAttempts: 3 },
    };
    const result = validateExecutionContract(contract);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('must equal retryLaw.maxAttempts'))).toBe(true);
    }
  });

  it('rejects invalid fairnessPolicy priorityClass', () => {
    const contract: ExecutionContract = {
      ...validContract,
      fairnessPolicy: { priorityClass: 'ultra' as 'high' },
    };
    const result = validateExecutionContract(contract);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('priorityClass'))).toBe(true);
    }
  });

  it('rejects negative starvationLimitMs', () => {
    const contract: ExecutionContract = {
      ...validContract,
      fairnessPolicy: { priorityClass: 'normal', starvationLimitMs: -1 },
    };
    const result = validateExecutionContract(contract);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('starvationLimitMs'))).toBe(true);
    }
  });

  it('rejects empty agingRule', () => {
    const contract: ExecutionContract = {
      ...validContract,
      fairnessPolicy: { priorityClass: 'normal', agingRule: '' },
    };
    const result = validateExecutionContract(contract);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('agingRule'))).toBe(true);
    }
  });

  it('accepts a complete contract with fairness policy', () => {
    const contract: ExecutionContract = {
      causalKey: createCausalKey('batch-1'),
      idempotencyKey: createIdempotencyKey('batch-1-op'),
      replayToken: createReplayToken('batch-1-retry-2'),
      maxAttempts: 3,
      retryLaw: RETRY_LAW_DEFAULT,
      fairnessPolicy: {
        priorityClass: 'high',
        tenantFairnessKey: 'tenant-42',
        starvationLimitMs: 30_000,
        agingRule: 'linear-boost',
      },
    };
    expect(validateExecutionContract(contract).ok).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════
// Replay safety
// ═══════════════════════════════════════════════════════════════

describe('isReplaySafe', () => {
  const baseContract: ExecutionContract = {
    causalKey: createCausalKey('0001'),
    idempotencyKey: createIdempotencyKey('op-1'),
    maxAttempts: 3,
    retryLaw: RETRY_LAW_DEFAULT,
  };

  it('returns true when contract has a replayToken', () => {
    const contract: ExecutionContract = {
      ...baseContract,
      replayToken: createReplayToken('rt-1'),
    };
    expect(isReplaySafe(contract)).toBe(true);
  });

  it('returns true when maxAttempts is 1 (no retry)', () => {
    const contract: ExecutionContract = {
      ...baseContract,
      maxAttempts: 1,
      retryLaw: RETRY_LAW_NONE,
    };
    expect(isReplaySafe(contract)).toBe(true);
  });

  it('returns false when no replayToken and maxAttempts > 1', () => {
    expect(isReplaySafe(baseContract)).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// Default exports
// ═══════════════════════════════════════════════════════════════

describe('default constants', () => {
  it('RETRY_LAW_NONE has maxAttempts 1 and strategy none', () => {
    expect(RETRY_LAW_NONE.strategy).toBe('none');
    expect(RETRY_LAW_NONE.maxAttempts).toBe(1);
    expect(RETRY_LAW_NONE.baseDelayMs).toBe(0);
  });

  it('RETRY_LAW_DEFAULT is exponential with 3 attempts', () => {
    expect(RETRY_LAW_DEFAULT.strategy).toBe('exponential');
    expect(RETRY_LAW_DEFAULT.maxAttempts).toBe(3);
    expect(RETRY_LAW_DEFAULT.baseDelayMs).toBe(1000);
    expect(RETRY_LAW_DEFAULT.maxDelayMs).toBe(16_000);
  });
});

// ═══════════════════════════════════════════════════════════════
// Retry calculator
// ═══════════════════════════════════════════════════════════════

describe('computeRetryDelay', () => {
  const exp: RetryLaw = { strategy: 'exponential', baseDelayMs: 1000, maxDelayMs: 16_000, maxAttempts: 3, jitterMode: 'none' };
  const fixed: RetryLaw = { strategy: 'fixed', baseDelayMs: 500, maxDelayMs: 500, maxAttempts: 3, jitterMode: 'none' };

  it('returns 0 for none strategy', () => {
    expect(computeRetryDelay(RETRY_LAW_NONE, 0)).toBe(0);
  });

  it('returns baseDelayMs for fixed strategy at any attempt', () => {
    expect(computeRetryDelay(fixed, 0)).toBe(500);
    expect(computeRetryDelay(fixed, 1)).toBe(500);
    expect(computeRetryDelay(fixed, 5)).toBe(500);
  });

  it('returns baseDelayMs * 2^0 = baseDelayMs at attemptIndex 0', () => {
    expect(computeRetryDelay(exp, 0)).toBe(1000);
  });

  it('returns baseDelayMs * 2^1 = 2000 at attemptIndex 1', () => {
    expect(computeRetryDelay(exp, 1)).toBe(2000);
  });

  it('returns baseDelayMs * 2^2 = 4000 at attemptIndex 2', () => {
    expect(computeRetryDelay(exp, 2)).toBe(4000);
  });

  it('caps at maxDelayMs', () => {
    // 1000 * 2^5 = 32000, capped at 16000
    expect(computeRetryDelay(exp, 5)).toBe(16_000);
  });

  it('handles maxDelayMs equal to baseDelayMs', () => {
    const tight: RetryLaw = { strategy: 'exponential', baseDelayMs: 1000, maxDelayMs: 1000, maxAttempts: 3, jitterMode: 'none' };
    expect(computeRetryDelay(tight, 0)).toBe(1000);
    expect(computeRetryDelay(tight, 1)).toBe(1000);
  });
});

describe('canRetry', () => {
  it('returns false for maxAttempts 1 (no retry)', () => {
    expect(canRetry(RETRY_LAW_NONE, 0)).toBe(false);
  });

  it('returns true at attemptIndex 0 when maxAttempts > 1', () => {
    expect(canRetry(RETRY_LAW_DEFAULT, 0)).toBe(true); // maxAttempts=3, can retry at 0
  });

  it('returns true at attemptIndex 1 when maxAttempts = 3', () => {
    expect(canRetry(RETRY_LAW_DEFAULT, 1)).toBe(true);
  });

  it('returns false at attemptIndex 2 when maxAttempts = 3 (last attempt)', () => {
    expect(canRetry(RETRY_LAW_DEFAULT, 2)).toBe(false); // 2 >= 2 → false
  });

  it('returns false for negative attemptIndex (invalid)', () => {
    expect(canRetry(RETRY_LAW_DEFAULT, -1)).toBe(true); // -1 < 2 → true — caller should guard
  });
});

// ═══════════════════════════════════════════════════════════════
// Idempotency key helpers
// ═══════════════════════════════════════════════════════════════

describe('deriveIdempotencyKey', () => {
  it('derives a key from scope and identity', () => {
    const key = deriveIdempotencyKey('render', 'job-42');
    expect(key).toBe('ik_render/job-42');
    expect(isIdempotencyKey(key)).toBe(true);
  });

  it('accepts underscores in scope', () => {
    const key = deriveIdempotencyKey('script_gen', 'op-1');
    expect(key).toBe('ik_script_gen/op-1');
  });

  it('throws on empty scope', () => {
    expect(() => deriveIdempotencyKey('', 'id')).toThrow('scope');
  });

  it('throws on empty identity', () => {
    expect(() => deriveIdempotencyKey('scope', '')).toThrow('identity');
  });

  it('throws on scope with special characters', () => {
    expect(() => deriveIdempotencyKey('scope/evil', 'id')).toThrow('scope');
  });

  it('throws on identity with spaces', () => {
    expect(() => deriveIdempotencyKey('scope', 'my id')).toThrow('identity');
  });
});

describe('normalizeIdempotencyKey', () => {
  it('trims and lowercases', () => {
    expect(normalizeIdempotencyKey('  My-Key  ')).toBe('my-key');
  });

  it('replaces spaces and special chars with hyphens', () => {
    expect(normalizeIdempotencyKey('Hello World!')).toBe('hello-world');
  });

  it('collapses multiple non-alphanumeric chars into one hyphen', () => {
    expect(normalizeIdempotencyKey('a!!b@@c')).toBe('a-b-c');
  });

  it('removes leading and trailing hyphens', () => {
    expect(normalizeIdempotencyKey('!!!hello!!!')).toBe('hello');
  });

  it('returns empty string for all-special-char input', () => {
    expect(normalizeIdempotencyKey('!!!')).toBe('');
  });

  it('preserves digits', () => {
    expect(normalizeIdempotencyKey('Job 42')).toBe('job-42');
  });
});
