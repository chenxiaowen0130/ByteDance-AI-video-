import { describe, it, expect } from 'vitest';
import {
  isLifecycleState,
  isTerminalState,
  isActiveLifecycleState,
  isRecoverableLifecycleState,
  classifyLifecycleState,
  canTransition,
  validateCheckpoint,
  validateFreezeRequest,
  validateThawRequest,
  validateRecoveryPlan,
  requiresCheckpointForRecovery,
  LIFECYCLE_STATES,
  CHECKPOINT_MODES,
  RECOVERY_STRATEGIES,
  type LifecycleState,
  type Checkpoint,
  type FreezeRequest,
  type ThawRequest,
  type RecoveryPlan,
} from '../index';

// ═══════════════════════════════════════════════════════════════
// LifecycleState
// ═══════════════════════════════════════════════════════════════

describe('LifecycleState', () => {
  it('recognises all valid states', () => {
    for (const state of LIFECYCLE_STATES) {
      expect(isLifecycleState(state)).toBe(true);
    }
  });

  it('rejects invalid states', () => {
    expect(isLifecycleState('')).toBe(false);
    expect(isLifecycleState('paused')).toBe(false);
    expect(isLifecycleState('stopped')).toBe(false);
    expect(isLifecycleState(null)).toBe(false);
    expect(isLifecycleState(undefined)).toBe(false);
  });
});

describe('isTerminalState', () => {
  it('returns true for completed and terminated', () => {
    expect(isTerminalState('completed')).toBe(true);
    expect(isTerminalState('terminated')).toBe(true);
  });

  it('returns false for non-terminal states', () => {
    expect(isTerminalState('initialized')).toBe(false);
    expect(isTerminalState('running')).toBe(false);
    expect(isTerminalState('failed')).toBe(false);
    expect(isTerminalState('frozen')).toBe(false);
  });
});

describe('isActiveLifecycleState', () => {
  it('returns true for running, freezing, thawing, recovering', () => {
    expect(isActiveLifecycleState('running')).toBe(true);
    expect(isActiveLifecycleState('freezing')).toBe(true);
    expect(isActiveLifecycleState('thawing')).toBe(true);
    expect(isActiveLifecycleState('recovering')).toBe(true);
  });

  it('returns false for idle/terminal states', () => {
    expect(isActiveLifecycleState('initialized')).toBe(false);
    expect(isActiveLifecycleState('frozen')).toBe(false);
    expect(isActiveLifecycleState('completed')).toBe(false);
    expect(isActiveLifecycleState('failed')).toBe(false);
    expect(isActiveLifecycleState('terminated')).toBe(false);
  });
});

describe('isRecoverableLifecycleState', () => {
  it('returns true for failed', () => {
    expect(isRecoverableLifecycleState('failed')).toBe(true);
  });

  it('returns false for frozen (idle suspension, not failure)', () => {
    expect(isRecoverableLifecycleState('frozen')).toBe(false);
  });

  it('returns false for non-recoverable states', () => {
    expect(isRecoverableLifecycleState('running')).toBe(false);
    expect(isRecoverableLifecycleState('completed')).toBe(false);
    expect(isRecoverableLifecycleState('terminated')).toBe(false);
    expect(isRecoverableLifecycleState('initialized')).toBe(false);
  });
});

describe('classifyLifecycleState', () => {
  it('classifies running as active', () => {
    expect(classifyLifecycleState('running')).toBe('active');
  });

  it('classifies initialized as idle', () => {
    expect(classifyLifecycleState('initialized')).toBe('idle');
  });

  it('classifies frozen as idle', () => {
    expect(classifyLifecycleState('frozen')).toBe('idle');
  });

  it('classifies completed as terminal', () => {
    expect(classifyLifecycleState('completed')).toBe('terminal');
  });

  it('classifies terminated as terminal', () => {
    expect(classifyLifecycleState('terminated')).toBe('terminal');
  });

  it('classifies failed as recoverable', () => {
    expect(classifyLifecycleState('failed')).toBe('recoverable');
  });
});

// ═══════════════════════════════════════════════════════════════
// canTransition
// ═══════════════════════════════════════════════════════════════

describe('canTransition', () => {
  it('allows initialized → running', () => {
    expect(canTransition('initialized', 'running')).toBe(true);
  });

  it('blocks initialized → completed (must go through running)', () => {
    expect(canTransition('initialized', 'completed')).toBe(false);
  });

  it('allows running → freezing', () => {
    expect(canTransition('running', 'freezing')).toBe(true);
  });

  it('allows running → failed', () => {
    expect(canTransition('running', 'failed')).toBe(true);
  });

  it('allows running → completed', () => {
    expect(canTransition('running', 'completed')).toBe(true);
  });

  it('blocks running → initialized', () => {
    expect(canTransition('running', 'initialized')).toBe(false);
  });

  it('allows freezing → frozen', () => {
    expect(canTransition('freezing', 'frozen')).toBe(true);
  });

  it('allows freezing → failed', () => {
    expect(canTransition('freezing', 'failed')).toBe(true);
  });

  it('allows frozen → thawing', () => {
    expect(canTransition('frozen', 'thawing')).toBe(true);
  });

  it('blocks frozen → running directly (must thaw)', () => {
    expect(canTransition('frozen', 'running')).toBe(false);
  });

  it('allows thawing → running', () => {
    expect(canTransition('thawing', 'running')).toBe(true);
  });

  it('allows thawing → failed', () => {
    expect(canTransition('thawing', 'failed')).toBe(true);
  });

  it('allows recovering → running', () => {
    expect(canTransition('recovering', 'running')).toBe(true);
  });

  it('allows recovering → failed', () => {
    expect(canTransition('recovering', 'failed')).toBe(true);
  });

  it('allows recovering → terminated', () => {
    expect(canTransition('recovering', 'terminated')).toBe(true);
  });

  it('allows failed → recovering', () => {
    expect(canTransition('failed', 'recovering')).toBe(true);
  });

  it('allows failed → terminated', () => {
    expect(canTransition('failed', 'terminated')).toBe(true);
  });

  it('blocks completed → any state (terminal)', () => {
    for (const state of LIFECYCLE_STATES) {
      expect(canTransition('completed', state)).toBe(false);
    }
  });

  it('blocks terminated → any state (terminal)', () => {
    for (const state of LIFECYCLE_STATES) {
      expect(canTransition('terminated', state)).toBe(false);
    }
  });

  it('returns false for invalid states', () => {
    expect(canTransition('bad' as LifecycleState, 'running')).toBe(false);
    expect(canTransition('running', 'bad' as LifecycleState)).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// Checkpoint validation
// ═══════════════════════════════════════════════════════════════

describe('validateCheckpoint', () => {
  const valid: Checkpoint = {
    checkpointId: 'ckpt-1',
    state: 'frozen',
    sequence: 0,
    schemaVersion: 'v1.0.0',
    causalKey: 'ck_0001',
    replayToken: 'rt_attempt-1',
  };

  it('accepts a valid checkpoint', () => {
    expect(validateCheckpoint(valid).ok).toBe(true);
  });

  it('accepts minimal checkpoint', () => {
    const c: Checkpoint = { checkpointId: 'c', state: 'running', sequence: 0 };
    expect(validateCheckpoint(c).ok).toBe(true);
  });

  it('rejects empty checkpointId', () => {
    const r = validateCheckpoint({ ...valid, checkpointId: '' });
    expect(r.ok).toBe(false);
  });

  it('rejects invalid state', () => {
    const r = validateCheckpoint({ ...valid, state: 'paused' as LifecycleState });
    expect(r.ok).toBe(false);
  });

  it('rejects negative sequence', () => {
    const r = validateCheckpoint({ ...valid, sequence: -1 });
    expect(r.ok).toBe(false);
  });

  it('rejects non-integer sequence', () => {
    const r = validateCheckpoint({ ...valid, sequence: 1.5 });
    expect(r.ok).toBe(false);
  });

  it('rejects empty schemaVersion', () => {
    const r = validateCheckpoint({ checkpointId: 'c', state: 'running', sequence: 0, schemaVersion: '' });
    expect(r.ok).toBe(false);
  });

  it('rejects empty causalKey', () => {
    const r = validateCheckpoint({ checkpointId: 'c', state: 'running', sequence: 0, causalKey: '' });
    expect(r.ok).toBe(false);
  });

  it('rejects empty replayToken', () => {
    const r = validateCheckpoint({ checkpointId: 'c', state: 'running', sequence: 0, replayToken: '' });
    expect(r.ok).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// Freeze/Thaw validation
// ═══════════════════════════════════════════════════════════════

describe('validateFreezeRequest', () => {
  it('accepts a valid full freeze', () => {
    const req: FreezeRequest = { targetId: 'wf-1', reason: 'maintenance', checkpointMode: 'full' };
    expect(validateFreezeRequest(req).ok).toBe(true);
  });

  it('rejects empty targetId', () => {
    expect(validateFreezeRequest({ targetId: '', reason: 'r', checkpointMode: 'none' }).ok).toBe(false);
  });

  it('rejects empty reason', () => {
    expect(validateFreezeRequest({ targetId: 't', reason: '', checkpointMode: 'none' }).ok).toBe(false);
  });

  it('rejects invalid checkpointMode', () => {
    expect(validateFreezeRequest({ targetId: 't', reason: 'r', checkpointMode: 'deep' as 'full' }).ok).toBe(false);
  });
});

describe('validateThawRequest', () => {
  it('accepts a minimal thaw', () => {
    const req: ThawRequest = { targetId: 'wf-1' };
    expect(validateThawRequest(req).ok).toBe(true);
  });

  it('accepts a thaw from checkpoint', () => {
    const req: ThawRequest = { targetId: 'wf-1', sourceCheckpointId: 'ckpt-1', desiredState: 'recovering' };
    expect(validateThawRequest(req).ok).toBe(true);
  });

  it('rejects empty targetId', () => {
    expect(validateThawRequest({ targetId: '' }).ok).toBe(false);
  });

  it('rejects empty sourceCheckpointId', () => {
    expect(validateThawRequest({ targetId: 't', sourceCheckpointId: '' }).ok).toBe(false);
  });

  it('rejects invalid desiredState', () => {
    expect(validateThawRequest({ targetId: 't', desiredState: 'frozen' as 'running' }).ok).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// RecoveryPlan validation
// ═══════════════════════════════════════════════════════════════

describe('validateRecoveryPlan', () => {
  it('accepts a restart strategy', () => {
    const plan: RecoveryPlan = { targetId: 'wf-1', failureState: 'failed', strategy: 'restart', allowDataLoss: false };
    expect(validateRecoveryPlan(plan).ok).toBe(true);
  });

  it('accepts resume-from-checkpoint with checkpointId', () => {
    const plan: RecoveryPlan = { targetId: 'wf-1', failureState: 'failed', strategy: 'resume-from-checkpoint', checkpointId: 'ckpt-1', allowDataLoss: false };
    expect(validateRecoveryPlan(plan).ok).toBe(true);
  });

  it('rejects resume-from-checkpoint without checkpointId', () => {
    const plan: RecoveryPlan = { targetId: 'wf-1', failureState: 'failed', strategy: 'resume-from-checkpoint', allowDataLoss: false };
    expect(validateRecoveryPlan(plan).ok).toBe(false);
  });

  it('rejects replay without checkpointId', () => {
    const plan: RecoveryPlan = { targetId: 'wf-1', failureState: 'failed', strategy: 'replay', allowDataLoss: true };
    expect(validateRecoveryPlan(plan).ok).toBe(false);
  });

  it('rejects invalid strategy', () => {
    const plan = { targetId: 'wf-1', failureState: 'failed', strategy: 'reboot', allowDataLoss: false } as unknown as RecoveryPlan;
    expect(validateRecoveryPlan(plan).ok).toBe(false);
  });
});

describe('requiresCheckpointForRecovery', () => {
  it('returns true for resume-from-checkpoint', () => {
    const plan: RecoveryPlan = { targetId: 'wf-1', failureState: 'failed', strategy: 'resume-from-checkpoint', checkpointId: 'c', allowDataLoss: false };
    expect(requiresCheckpointForRecovery(plan)).toBe(true);
  });

  it('returns true for replay', () => {
    const plan: RecoveryPlan = { targetId: 'wf-1', failureState: 'failed', strategy: 'replay', checkpointId: 'c', allowDataLoss: false };
    expect(requiresCheckpointForRecovery(plan)).toBe(true);
  });

  it('returns false for restart', () => {
    const plan: RecoveryPlan = { targetId: 'wf-1', failureState: 'failed', strategy: 'restart', allowDataLoss: false };
    expect(requiresCheckpointForRecovery(plan)).toBe(false);
  });

  it('returns false for manual', () => {
    const plan: RecoveryPlan = { targetId: 'wf-1', failureState: 'failed', strategy: 'manual', allowDataLoss: false };
    expect(requiresCheckpointForRecovery(plan)).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// Constants
// ═══════════════════════════════════════════════════════════════

describe('constants', () => {
  it('LIFECYCLE_STATES has 9 values', () => {
    expect(LIFECYCLE_STATES).toHaveLength(9);
  });

  it('CHECKPOINT_MODES has 3 values', () => {
    expect(CHECKPOINT_MODES).toEqual(['none', 'shallow', 'full']);
  });

  it('RECOVERY_STRATEGIES has 4 values', () => {
    expect(RECOVERY_STRATEGIES).toEqual(['restart', 'resume-from-checkpoint', 'replay', 'manual']);
  });
});

// ═══════════════════════════════════════════════════════════════
// Shutdown / Drain protocol
// ═══════════════════════════════════════════════════════════════

import {
  createShutdownTrace,
  validateShutdownPlan,
  validateShutdownTrace,
  getNextShutdownStep,
  recordShutdownStepResult,
  isShutdownComplete,
  isShutdownFailed,
  type ShutdownPlan,
  type ShutdownStep,
  type ShutdownTrace,
} from '../index';

function makeStep(id: string, order: number, opts?: { required?: boolean; dependsOn?: string[] }): ShutdownStep {
  return { id, order, required: opts?.required ?? true, dependsOn: opts?.dependsOn };
}

const SIMPLE_PLAN: ShutdownPlan = {
  steps: [
    makeStep('stop-connections', 0),
    makeStep('close-queue', 1, { required: false }),
    makeStep('close-db', 2),
  ],
  continueOnOptionalFailure: true,
};

describe('validateShutdownPlan', () => {
  it('accepts a valid plan', () => {
    expect(validateShutdownPlan(SIMPLE_PLAN).ok).toBe(true);
  });

  it('rejects empty steps array', () => {
    const r = validateShutdownPlan({ steps: [], continueOnOptionalFailure: true });
    expect(r.ok).toBe(false);
  });

  it('rejects duplicate step IDs', () => {
    const plan: ShutdownPlan = {
      steps: [makeStep('a', 0), makeStep('a', 1)],
      continueOnOptionalFailure: true,
    };
    const r = validateShutdownPlan(plan);
    expect(r.ok).toBe(false);
  });

  it('rejects step with empty id', () => {
    const plan: ShutdownPlan = {
      steps: [{ id: '', order: 0, required: true }],
      continueOnOptionalFailure: true,
    };
    expect(validateShutdownPlan(plan).ok).toBe(false);
  });

  it('rejects unknown dependency', () => {
    const plan: ShutdownPlan = {
      steps: [makeStep('a', 0, { dependsOn: ['nonexistent'] })],
      continueOnOptionalFailure: true,
    };
    const r = validateShutdownPlan(plan);
    expect(r.ok).toBe(false);
  });

  it('rejects cyclic dependency', () => {
    const plan: ShutdownPlan = {
      steps: [
        makeStep('a', 0, { dependsOn: ['b'] }),
        makeStep('b', 1, { dependsOn: ['a'] }),
      ],
      continueOnOptionalFailure: true,
    };
    const r = validateShutdownPlan(plan);
    expect(r.ok).toBe(false);
  });

  it('rejects negative order', () => {
    const plan: ShutdownPlan = {
      steps: [{ id: 'a', order: -1, required: true }],
      continueOnOptionalFailure: true,
    };
    const r = validateShutdownPlan(plan);
    expect(r.ok).toBe(false);
  });
});

describe('createShutdownTrace', () => {
  it('creates an idle trace with no results', () => {
    const trace = createShutdownTrace(SIMPLE_PLAN);
    expect(trace.state).toBe('idle');
    expect(trace.results).toEqual([]);
  });
});

describe('getNextShutdownStep', () => {
  it('returns first step for fresh trace', () => {
    const trace = createShutdownTrace(SIMPLE_PLAN);
    const step = getNextShutdownStep(SIMPLE_PLAN, trace);
    expect(step?.id).toBe('stop-connections');
  });

  it('returns second step after first completes', () => {
    let trace = createShutdownTrace(SIMPLE_PLAN);
    trace = recordShutdownStepResult(SIMPLE_PLAN, trace, { stepId: 'stop-connections', state: 'completed' });
    const step = getNextShutdownStep(SIMPLE_PLAN, trace);
    expect(step?.id).toBe('close-queue');
  });

  it('skips already-recorded steps', () => {
    let trace = createShutdownTrace(SIMPLE_PLAN);
    trace = recordShutdownStepResult(SIMPLE_PLAN, trace, { stepId: 'stop-connections', state: 'completed' });
    trace = recordShutdownStepResult(SIMPLE_PLAN, trace, { stepId: 'close-queue', state: 'completed' });
    const step = getNextShutdownStep(SIMPLE_PLAN, trace);
    expect(step?.id).toBe('close-db');
  });

  it('returns undefined when all steps recorded', () => {
    let trace = createShutdownTrace(SIMPLE_PLAN);
    for (const id of ['stop-connections', 'close-queue', 'close-db']) {
      trace = recordShutdownStepResult(SIMPLE_PLAN, trace, { stepId: id, state: 'completed' });
    }
    expect(getNextShutdownStep(SIMPLE_PLAN, trace)).toBeUndefined();
  });

  it('returns undefined for completed trace', () => {
    const trace: ShutdownTrace = { state: 'completed', results: [] };
    expect(getNextShutdownStep(SIMPLE_PLAN, trace)).toBeUndefined();
  });

  it('waits for dependencies before returning dependent step', () => {
    const plan: ShutdownPlan = {
      steps: [
        makeStep('a', 0),
        makeStep('b', 1, { dependsOn: ['a'] }),
        makeStep('c', 2),
      ],
      continueOnOptionalFailure: true,
    };
    let trace = createShutdownTrace(plan);
    // First should be 'a' or 'c' — both have no deps, 'a' has lower order
    expect(getNextShutdownStep(plan, trace)?.id).toBe('a');
    trace = recordShutdownStepResult(plan, trace, { stepId: 'a', state: 'completed' });
    // Now 'b' (dep on a satisfied) and 'c' — 'b' has lower order
    expect(getNextShutdownStep(plan, trace)?.id).toBe('b');
  });
});

describe('recordShutdownStepResult', () => {
  it('completes shutdown after all required steps succeed', () => {
    let trace = createShutdownTrace(SIMPLE_PLAN);
    trace = recordShutdownStepResult(SIMPLE_PLAN, trace, { stepId: 'stop-connections', state: 'completed' });
    trace = recordShutdownStepResult(SIMPLE_PLAN, trace, { stepId: 'close-queue', state: 'completed' });
    trace = recordShutdownStepResult(SIMPLE_PLAN, trace, { stepId: 'close-db', state: 'completed' });
    expect(trace.state).toBe('completed');
    expect(isShutdownComplete(trace)).toBe(true);
  });

  it('fails on required step failure', () => {
    let trace = createShutdownTrace(SIMPLE_PLAN);
    trace = recordShutdownStepResult(SIMPLE_PLAN, trace, { stepId: 'stop-connections', state: 'failed' });
    expect(trace.state).toBe('failed');
    expect(isShutdownFailed(trace)).toBe(true);
  });

  it('continues on optional failure when continueOnOptionalFailure is true', () => {
    let trace = createShutdownTrace(SIMPLE_PLAN);
    trace = recordShutdownStepResult(SIMPLE_PLAN, trace, { stepId: 'stop-connections', state: 'completed' });
    trace = recordShutdownStepResult(SIMPLE_PLAN, trace, { stepId: 'close-queue', state: 'failed' }); // optional
    expect(trace.state).toBe('draining'); // continues
    trace = recordShutdownStepResult(SIMPLE_PLAN, trace, { stepId: 'close-db', state: 'completed' });
    expect(trace.state).toBe('completed');
  });

  it('fails on optional failure when continueOnOptionalFailure is false', () => {
    const strictPlan: ShutdownPlan = { ...SIMPLE_PLAN, continueOnOptionalFailure: false };
    let trace = createShutdownTrace(strictPlan);
    trace = recordShutdownStepResult(strictPlan, trace, { stepId: 'stop-connections', state: 'completed' });
    trace = recordShutdownStepResult(strictPlan, trace, { stepId: 'close-queue', state: 'failed' });
    expect(trace.state).toBe('failed');
  });

  it('throws on duplicate recording', () => {
    let trace = createShutdownTrace(SIMPLE_PLAN);
    trace = recordShutdownStepResult(SIMPLE_PLAN, trace, { stepId: 'stop-connections', state: 'completed' });
    expect(() => recordShutdownStepResult(SIMPLE_PLAN, trace, { stepId: 'stop-connections', state: 'completed' }))
      .toThrow('already been recorded');
  });

  it('throws on unknown step id', () => {
    const trace = createShutdownTrace(SIMPLE_PLAN);
    expect(() => recordShutdownStepResult(SIMPLE_PLAN, trace, { stepId: 'nonexistent', state: 'completed' }))
      .toThrow('Unknown step id');
  });

  it('immutable — original trace is unchanged', () => {
    const trace = createShutdownTrace(SIMPLE_PLAN);
    const next = recordShutdownStepResult(SIMPLE_PLAN, trace, { stepId: 'stop-connections', state: 'completed' });
    expect(trace.state).toBe('idle');
    expect(next.state).toBe('draining');
  });

  it('skipped optional steps count as completed for required check', () => {
    const plan: ShutdownPlan = {
      steps: [makeStep('a', 0, { required: false })],
      continueOnOptionalFailure: true,
    };
    let trace = createShutdownTrace(plan);
    trace = recordShutdownStepResult(plan, trace, { stepId: 'a', state: 'skipped' });
    expect(trace.state).toBe('completed');
  });
});

describe('validateShutdownTrace', () => {
  it('accepts a valid completed trace', () => {
    let trace = createShutdownTrace(SIMPLE_PLAN);
    for (const id of ['stop-connections', 'close-queue', 'close-db']) {
      trace = recordShutdownStepResult(SIMPLE_PLAN, trace, { stepId: id, state: 'completed' });
    }
    expect(validateShutdownTrace(SIMPLE_PLAN, trace).ok).toBe(true);
  });

  it('rejects completed state with missing steps', () => {
    const trace: ShutdownTrace = { state: 'completed', results: [] };
    const r = validateShutdownTrace(SIMPLE_PLAN, trace);
    expect(r.ok).toBe(false);
  });

  it('rejects duplicate step results', () => {
    const trace: ShutdownTrace = {
      state: 'draining',
      results: [
        { stepId: 'a', state: 'completed' },
        { stepId: 'a', state: 'completed' },
      ],
    };
    const plan: ShutdownPlan = { steps: [makeStep('a', 0)], continueOnOptionalFailure: true };
    expect(validateShutdownTrace(plan, trace).ok).toBe(false);
  });
});
