/**
 * Correlation ID — Regression Tests (v??)
 *
 * Verifies that correlationId flows correctly through the workflow pipeline.
 * A single correlationId ties together all operations from request boundary
 * through workflow nodes, queue jobs, render progress, and error results.
 */
import { describe, it, expect } from 'vitest';
import { WorkflowContext } from './workflow-context';
import type { UserInput } from '../types/workflow-types';

function makeBasicInput(): UserInput {
  return {
    prompt: 'Test prompt',
    sceneCount: 3,
    durationTarget: 60,
    stylePreset: 'modern',
    productCategory: 'Test Category',
    tone: 'professional',
    targetAudience: 'marketers',
  };
}

describe('correlationId — generation', () => {
  it('defaults to workflowId when not provided', () => {
    const ctx = new WorkflowContext('wf-1', makeBasicInput());
    expect(ctx.correlationId).toBe('wf-1');
    expect(ctx.correlationId.length).toBeGreaterThan(0);
  });

  it('uses caller-provided correlationId when given', () => {
    const ctx = new WorkflowContext('wf-2', makeBasicInput(), 'corr-abc-123');
    expect(ctx.correlationId).toBe('corr-abc-123');
    expect(ctx.workflowId).toBe('wf-2'); // workflowId is independent
  });

  it('preserves correlationId in snapshot', () => {
    const ctx = new WorkflowContext('wf-3', makeBasicInput(), 'corr-xyz');
    const snap = ctx.snapshot();
    expect(snap.correlationId).toBe('corr-xyz');
    expect(snap.workflowId).toBe('wf-3');
  });
});

describe('correlationId — isolation', () => {
  it('parallel workflows have distinct correlationIds', () => {
    const ctx1 = new WorkflowContext('wf-a', makeBasicInput(), 'corr-1');
    const ctx2 = new WorkflowContext('wf-b', makeBasicInput(), 'corr-2');

    expect(ctx1.correlationId).toBe('corr-1');
    expect(ctx2.correlationId).toBe('corr-2');
    expect(ctx1.correlationId).not.toBe(ctx2.correlationId);
  });

  it('two workflows with same caller-provided correlationId are allowed', () => {
    // correlationId is NOT an idempotency key — same ID ≠ same request
    const ctx1 = new WorkflowContext('wf-1', makeBasicInput(), 'corr-shared');
    const ctx2 = new WorkflowContext('wf-2', makeBasicInput(), 'corr-shared');

    expect(ctx1.correlationId).toBe('corr-shared');
    expect(ctx2.correlationId).toBe('corr-shared');
    expect(ctx1.workflowId).not.toBe(ctx2.workflowId);
  });

  it('correlationId remains constant after context mutations', () => {
    const ctx = new WorkflowContext('wf-x', makeBasicInput(), 'corr-x');
    ctx.set('scriptOutput', { title: 'test' });
    ctx.set('storyboardOutput', { scenes: [] });

    // correlationId is readonly — never changes
    expect(ctx.correlationId).toBe('corr-x');
  });
});

describe('correlationId — retroactive compatibility', () => {
  it('existing tests without correlationId param still work', () => {
    // Verify backward compatibility: no correlationId param = defaults to workflowId
    const ctx = new WorkflowContext('legacy-wf', makeBasicInput());
    expect(ctx.correlationId).toBe('legacy-wf');
    expect(ctx.workflowId).toBe('legacy-wf');
  });
});
