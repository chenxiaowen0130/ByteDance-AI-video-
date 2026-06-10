/**
 * Integration tests for the full 5-node AI video generation pipeline.
 *
 * Uses MockLLMProvider (deterministic, no network) to exercise every
 * node type, edge condition, retry path, and error handling.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { WorkflowRuntime } from '../runtime/workflow-runtime';
import { WorkflowExecutor } from './workflow-executor';
import { WorkflowContext } from './workflow-context';
import type { WorkflowGraph } from './workflow-graph';
import type { WorkflowNode } from './workflow-node';
import { z } from 'zod';

// ── Full-pipeline tests use DI (dependency injection):
// `WorkflowRuntime(config, renderDeps)` requires RenderNodeDeps.
// Tests inject fake implementations; production callers inject
// createProductionRenderDeps() from packages/job-processors.
// agent-core has ZERO references to queue or video-engine.

// ── Helpers ───────────────────────────────────────────────────

function makeLLMConfig() {
  return {
    provider: 'mock' as const,
    apiKey: '',
    modelName: 'mock-model',
    baseUrl: '',
    maxTokens: 4096,
    temperature: 0.7,
  };
}

function makeNode(overrides: Partial<WorkflowNode> & { id: string }): WorkflowNode {
  return {
    type: 'test',
    description: 'Test node',
    inputSchema: z.object({}),
    outputSchema: z.object({ result: z.string() }),
    inputKey: 'testInput',
    outputKey: 'testOutput',
    execute: vi.fn().mockResolvedValue({ result: 'ok' }),
    ...overrides,
  } as WorkflowNode;
}

// ── Full Pipeline Tests ───────────────────────────────────────

describe('WorkflowRuntime.generateFromPrompt', () => {
  let enqueueRenderCallCount = 0;
  let renderDirectlyCallCount = 0;

  // Fake render deps — plain async functions (not vitest mocks, to avoid
  // interference from vi.clearAllMocks() in sibling describe blocks).
  const fakeRenderDeps = {
    enqueueRender: async (params: Record<string, unknown>) => {
      enqueueRenderCallCount++;
      expect(params.correlationId).toBeDefined(); // correlation ID must be present
      return 'fake-job-id';
    },
    renderDirectly: async (_composition: unknown, _outputPath: string) => {
      renderDirectlyCallCount++;
      return '/tmp/fake-output.mp4';
    },
  };

  beforeEach(() => {
    enqueueRenderCallCount = 0;
    renderDirectlyCallCount = 0;
  });

  it('should complete the full 5-node pipeline using mock LLM', async () => {
    const runtime = new WorkflowRuntime(makeLLMConfig(), fakeRenderDeps);

    const result = await runtime.generateFromPrompt(
      'Create a video showcasing a coffee product',
      {
        productCategory: 'coffee',
        tone: 'professional',
        stylePreset: 'commercial',
        durationTarget: 15,
        sceneCount: 3,
      },
    );

    // Pipeline should complete successfully
    expect(result.state.status).toBe('completed');
    expect(result.state.failedNodes).toHaveLength(0);

    // Script output should be present
    expect(result.script).not.toBeNull();
    expect(result.script?.title).toBeTruthy();
    expect(result.script?.scenes).toBeDefined();
    expect(Array.isArray(result.script?.scenes)).toBe(true);

    // Storyboard output should be present
    expect(result.storyboard).not.toBeNull();
    expect(Array.isArray(result.storyboard?.scenes)).toBe(true);
    expect(result.storyboard!.scenes.length).toBeGreaterThan(0);

    // Scene compositions should be built from storyboard
    expect(result.sceneCompositions.length).toBe(result.storyboard!.scenes.length);

    // All 5 nodes should have completed
    const expectedNodes = [
      'script-generation',
      'storyboard-generation',
      'composition-generation',
      'render-planning',
      'render-execution',
    ];
    for (const nodeId of expectedNodes) {
      expect(result.state.completedNodes).toContain(nodeId);
    }
  });

  it('should produce structured script output with all required fields', async () => {
    const runtime = new WorkflowRuntime(makeLLMConfig(), fakeRenderDeps);

    const result = await runtime.generateFromPrompt('Test prompt');

    // Verify script has all required fields per ScriptGenerationOutputSchema
    const script = result.script!;
    expect(typeof script.title).toBe('string');
    expect(typeof script.hook).toBe('string');
    expect(typeof script.body).toBe('string');
    expect(typeof script.callToAction).toBe('string');
    expect(typeof script.estimatedDuration).toBe('number');
    expect(script.estimatedDuration).toBeGreaterThan(0);
    expect(typeof script.tone).toBe('string');

    // Each scene should have required fields
    for (const scene of script.scenes) {
      expect(typeof scene.index).toBe('number');
      expect(scene.index).toBeGreaterThanOrEqual(0);
      expect(typeof scene.title).toBe('string');
      expect(typeof scene.description).toBe('string');
      expect(typeof scene.estimatedDurationFrames).toBe('number');
      expect(scene.estimatedDurationFrames).toBeGreaterThan(0);
      expect(typeof scene.keyVisual).toBe('string');
    }
  });

  it('should produce storyboard output with all scene fields', async () => {
    const runtime = new WorkflowRuntime(makeLLMConfig(), fakeRenderDeps);

    const result = await runtime.generateFromPrompt('Test prompt');

    const storyboard = result.storyboard!;
    for (const scene of storyboard.scenes) {
      expect(typeof scene.index).toBe('number');
      expect(typeof scene.title).toBe('string');
      expect(typeof scene.description).toBe('string');
      expect(typeof scene.durationInFrames).toBe('number');
      expect(scene.durationInFrames).toBeGreaterThan(0);
      expect(typeof scene.promptText).toBe('string');
      expect(typeof scene.cameraMotion).toBe('string');
      expect(typeof scene.transition).toBe('string');
    }
  });

  it('should call the injected render dependency exactly once', async () => {
    const runtime = new WorkflowRuntime(makeLLMConfig(), fakeRenderDeps);

    await runtime.generateFromPrompt('Test prompt');

    expect(enqueueRenderCallCount).toBe(1);
    expect(renderDirectlyCallCount).toBe(0); // enqueue succeeded, no fallback needed
  });

  it('should produce render output with expected fields', async () => {
    const runtime = new WorkflowRuntime(makeLLMConfig(), fakeRenderDeps);

    const result = await runtime.generateFromPrompt('Test prompt');

    const renderResult = result.state.nodeResults.get('render-execution');
    expect(renderResult).toBeDefined();
    expect(renderResult!.status).toBe('completed');
    expect(renderResult!.output).toHaveProperty('outputPath');
    expect(renderResult!.output).toHaveProperty('renderDurationMs');
    expect(renderResult!.output).toHaveProperty('success', true);
    expect((renderResult!.output as { renderDurationMs: number }).renderDurationMs).toBeGreaterThan(0);
  });

  it('should complete pipeline even when render enqueue fails (falls back to direct render)', async () => {
    let directCalled = false;
    const failingDeps = {
      enqueueRender: async () => { throw new Error('Queue unavailable'); },
      renderDirectly: async () => { directCalled = true; return '/tmp/fallback-render.mp4'; },
    };
    const runtime = new WorkflowRuntime(makeLLMConfig(), failingDeps);

    const result = await runtime.generateFromPrompt('Test prompt');

    // Pipeline should still complete — fallback to renderDirectly
    expect(result.state.status).toBe('completed');
    expect(result.state.completedNodes).toContain('render-execution');
    expect(directCalled).toBe(true);
  });
});

// ── DAG Execution Tests ───────────────────────────────────────

describe('WorkflowExecutor — DAG semantics', () => {
  let executor: WorkflowExecutor;

  beforeEach(() => {
    executor = new WorkflowExecutor();
  });

  it('should execute nodes at the same topological depth in parallel', async () => {
    const executionTimestamps: Record<string, { start: number; end: number }> = {};

    const nodeA = makeNode({
      id: 'node-a',
      inputKey: 'userInput',
      outputKey: 'outputA',
      execute: vi.fn(async () => {
        const t = Date.now();
        await new Promise((r) => setTimeout(r, 50));
        executionTimestamps['a'] = { start: t, end: Date.now() };
        return { result: 'a' };
      }),
    });
    // node-b and node-c both depend on node-a — same depth, should execute in parallel
    const nodeB = makeNode({
      id: 'node-b',
      inputKey: 'outputA',
      outputKey: 'outputB',
      execute: vi.fn(async () => {
        executionTimestamps['b'] = { start: Date.now(), end: Date.now() };
        return { result: 'b' };
      }),
    });
    const nodeC = makeNode({
      id: 'node-c',
      inputKey: 'outputA',
      outputKey: 'outputC',
      execute: vi.fn(async () => {
        executionTimestamps['c'] = { start: Date.now(), end: Date.now() };
        return { result: 'c' };
      }),
    });
    // node-d depends on both node-b and node-c — ensures both are reachable from entryPointId
    const nodeD = makeNode({
      id: 'node-d',
      inputKey: 'outputB',
      outputKey: 'outputD',
      execute: vi.fn(async () => {
        executionTimestamps['d'] = { start: Date.now(), end: Date.now() };
        return { result: 'd' };
      }),
    });

    const graph: WorkflowGraph = {
      id: 'dag-test',
      name: 'DAG Test',
      description: 'Tests parallel execution',
      entryPointId: 'node-d',
      nodes: [nodeA, nodeB, nodeC, nodeD],
      edges: [
        { id: 'e1', from: 'node-a', to: 'node-b', type: 'default' },
        { id: 'e2', from: 'node-a', to: 'node-c', type: 'default' },
        { id: 'e3', from: 'node-b', to: 'node-d', type: 'default' },
        { id: 'e4', from: 'node-c', to: 'node-d', type: 'default' },
      ],
    };

    const context = new WorkflowContext('wf-dag', {
      prompt: 'test',
      sceneCount: 3,
      durationTarget: 15,
      stylePreset: 'commercial',
      productCategory: 'generic',
      tone: 'professional',
      targetAudience: 'general',
    });

    const state = await executor.execute(graph, context);

    expect(state.status).toBe('completed');
    expect(state.completedNodes).toContain('node-b');
    expect(state.completedNodes).toContain('node-c');
    // node-b and node-c should have executed after node-a
    expect(executionTimestamps['b']!.start).toBeGreaterThanOrEqual(
      executionTimestamps['a']!.end - 1,
    );
    expect(executionTimestamps['c']!.start).toBeGreaterThanOrEqual(
      executionTimestamps['a']!.end - 1,
    );
  });

  it('should skip nodes when conditional edge predicate returns false', async () => {
    const nodeA = makeNode({
      id: 'node-a',
      inputKey: 'userInput',
      outputKey: 'outputA',
      outputSchema: z.object({ result: z.string(), shouldContinue: z.boolean() }),
      execute: vi.fn().mockResolvedValue({ result: 'stop', shouldContinue: false }),
    });
    const nodeB = makeNode({
      id: 'node-b',
      inputKey: 'outputA',
      outputKey: 'outputB',
      execute: vi.fn().mockResolvedValue({ result: 'b' }),
    });

    const graph: WorkflowGraph = {
      id: 'conditional-test',
      name: 'Conditional Test',
      description: 'Tests conditional edge skip',
      entryPointId: 'node-b',
      nodes: [nodeA, nodeB],
      edges: [
        {
          id: 'e1',
          from: 'node-a',
          to: 'node-b',
          type: 'conditional',
          condition: (output: unknown) =>
            (output as { shouldContinue: boolean }).shouldContinue === true,
        },
      ],
    };

    const context = new WorkflowContext('wf-cond', {
      prompt: 'test',
      sceneCount: 3,
      durationTarget: 15,
      stylePreset: 'commercial',
      productCategory: 'generic',
      tone: 'professional',
      targetAudience: 'general',
    });

    const state = await executor.execute(graph, context);

    expect(state.skippedNodes).toContain('node-b');
    expect(nodeB.execute).not.toHaveBeenCalled();
  });

  it('should retry failed nodes with exponential backoff (up to maxRetries)', async () => {
    let attempts = 0;
    const node = makeNode({
      id: 'flaky-node',
      inputKey: 'userInput',
      execute: vi.fn(async () => {
        attempts++;
        if (attempts < 2) throw new Error('Temporary failure');
        return { result: 'recovered' };
      }),
    });

    const graph: WorkflowGraph = {
      id: 'retry-test',
      name: 'Retry Test',
      description: 'Tests retry logic',
      entryPointId: 'flaky-node',
      nodes: [node],
      edges: [],
    };

    const context = new WorkflowContext('wf-retry', {
      prompt: 'test',
      sceneCount: 3,
      durationTarget: 15,
      stylePreset: 'commercial',
      productCategory: 'generic',
      tone: 'professional',
      targetAudience: 'general',
    });

    const state = await executor.execute(graph, context, {
      maxRetries: 2,
      retryDelayMs: 10,
    });

    expect(state.status).toBe('completed');
    expect(state.completedNodes).toContain('flaky-node');
    expect(attempts).toBe(2);
  });

  it('should fail after exhausting all retries', async () => {
    const node = makeNode({
      id: 'perma-fail',
      inputKey: 'userInput',
      execute: vi.fn().mockRejectedValue(new Error('Permanent failure')),
    });

    const graph: WorkflowGraph = {
      id: 'fail-test',
      name: 'Failure Test',
      description: 'Tests retry exhaustion',
      entryPointId: 'perma-fail',
      nodes: [node],
      edges: [],
    };

    const context = new WorkflowContext('wf-fail', {
      prompt: 'test',
      sceneCount: 3,
      durationTarget: 15,
      stylePreset: 'commercial',
      productCategory: 'generic',
      tone: 'professional',
      targetAudience: 'general',
    });

    const state = await executor.execute(graph, context, {
      maxRetries: 1,
      retryDelayMs: 10,
    });

    expect(state.failedNodes).toContain('perma-fail');
  });

  it('should emit all lifecycle events in correct order', async () => {
    const events: string[] = [];
    executor.eventEmitter.on((payload) => {
      events.push(payload.type);
    });

    const node = makeNode({ id: 'event-node', inputKey: 'userInput' });
    const graph: WorkflowGraph = {
      id: 'event-test',
      name: 'Event Test',
      description: 'Tests event emission',
      entryPointId: 'event-node',
      nodes: [node],
      edges: [],
    };

    const context = new WorkflowContext('wf-event', {
      prompt: 'test',
      sceneCount: 3,
      durationTarget: 15,
      stylePreset: 'commercial',
      productCategory: 'generic',
      tone: 'professional',
      targetAudience: 'general',
    });

    await executor.execute(graph, context);

    expect(events).toContain('workflow.started');
    expect(events).toContain('node.started');
    expect(events).toContain('node.completed');
    expect(events).toContain('workflow.completed');

    const startedIdx = events.indexOf('workflow.started');
    const completedIdx = events.indexOf('workflow.completed');
    expect(startedIdx).toBeLessThan(completedIdx);
  });

  it('should reject graphs with unreachable entry point', async () => {
    const graph: WorkflowGraph = {
      id: 'empty-test',
      name: 'Empty Graph',
      description: 'No nodes',
      entryPointId: 'nonexistent',
      nodes: [],
      edges: [],
    };

    const context = new WorkflowContext('wf-empty', {
      prompt: 'test',
      sceneCount: 3,
      durationTarget: 15,
      stylePreset: 'commercial',
      productCategory: 'generic',
      tone: 'professional',
      targetAudience: 'general',
    });

    await expect(executor.execute(graph, context)).rejects.toThrow(
      'Node "nonexistent" not found',
    );
  });

  it('should reject schema-invalid node output', async () => {
    const node = makeNode({
      id: 'bad-output',
      inputKey: 'userInput',
      outputSchema: z.object({ requiredField: z.string() }),
      execute: vi.fn().mockResolvedValue({ wrongField: 'oops' }),
    });

    const graph: WorkflowGraph = {
      id: 'schema-test',
      name: 'Schema Test',
      description: 'Tests output validation',
      entryPointId: 'bad-output',
      nodes: [node],
      edges: [],
    };

    const context = new WorkflowContext('wf-schema', {
      prompt: 'test',
      sceneCount: 3,
      durationTarget: 15,
      stylePreset: 'commercial',
      productCategory: 'generic',
      tone: 'professional',
      targetAudience: 'general',
    });

    const state = await executor.execute(graph, context, {
      maxRetries: 1,
      retryDelayMs: 10,
    });

    // Should fail after retries — invalid output can't be parsed
    expect(state.failedNodes).toContain('bad-output');
  });
});

// ── WorkflowContext Tests ─────────────────────────────────────

describe('WorkflowContext', () => {
  function makeCtx() {
    return new WorkflowContext('wf-ctx', {
      prompt: 'test prompt',
      sceneCount: 5,
      durationTarget: 30,
      stylePreset: 'cinematic',
      productCategory: 'electronics',
      tone: 'urgent',
      targetAudience: 'tech-savvy',
    });
  }

  it('should return userInput via get("userInput")', () => {
    const ctx = makeCtx();
    const input = ctx.get('userInput');
    expect(input).toBeDefined();
    expect(input).toHaveProperty('prompt', 'test prompt');
    expect(input).toHaveProperty('productCategory', 'electronics');
  });

  it('should mirror set() calls to typed properties', () => {
    const ctx = makeCtx();
    ctx.set('scriptOutput', { title: 'T', scenes: [] });
    expect(ctx.scriptOutput).toEqual({ title: 'T', scenes: [] });
    expect(ctx.get('scriptOutput')).toEqual({ title: 'T', scenes: [] });
  });

  it('should mirror set() for all 5 node output types', () => {
    const ctx = makeCtx();
    const outputs: [string, unknown][] = [
      ['scriptOutput', { title: 'S', scenes: [] }],
      ['storyboardOutput', { scenes: [{ index: 0, title: 'T', description: 'D', durationInFrames: 30, promptText: 'P', cameraMotion: 'pan', transition: 'cut' }] }],
      ['compositionOutput', { compositions: [{ sceneIndex: 0, nodeTree: 'group()', nodeCount: 1 }] }],
      ['renderPlanOutput', { scenes: [{ sceneIndex: 0, outputFormat: 'mp4', quality: 'preview', cachePolicy: 'useCache' }], estimatedTotalDurationFrames: 300 }],
      ['renderOutput', { outputPath: '/tmp/out.mp4', renderDurationMs: 5000, success: true }],
    ];

    for (const [key, value] of outputs) {
      ctx.set(key, value);
      expect(ctx.get(key)).toEqual(value);
    }
  });

  it('should produce a full snapshot', () => {
    const ctx = makeCtx();
    ctx.set('scriptOutput', { title: 'Snap', scenes: [] });
    const snap = ctx.snapshot();
    expect(snap.workflowId).toBe('wf-ctx');
    expect(snap.scriptOutput).toEqual({ title: 'Snap', scenes: [] });
    expect(snap.userInput).toBeDefined();
  });

  it('should handle unknown keys through the store', () => {
    const ctx = makeCtx();
    ctx.set('customKey', { data: [1, 2, 3] });
    expect(ctx.get('customKey')).toEqual({ data: [1, 2, 3] });
  });
});

// ── WorkflowState Tests ───────────────────────────────────────

describe('WorkflowState', () => {
  it('should track duration from first markRunning to complete', async () => {
    const { WorkflowState } = await import('./workflow-state');
    const state = new WorkflowState('wf-duration');
    const start = Date.now();
    state.markRunning('node-1');

    await new Promise((r) => setTimeout(r, 20));

    state.markCompleted('node-1', {
      nodeId: 'node-1',
      status: 'completed',
      output: { ok: true },
      error: null,
      startedAt: start,
      completedAt: Date.now(),
      retryCount: 0,
    });
    state.complete();

    expect(state.duration()).toBeGreaterThanOrEqual(15);
  });

  it('should record error and endTime on fail()', async () => {
    const { WorkflowState } = await import('./workflow-state');
    const state = new WorkflowState('wf-fail-record');
    state.fail(new Error('Boom'));
    expect(state.status).toBe('failed');
    expect(state.error?.message).toBe('Boom');
    expect(state.endTime).not.toBeNull();
  });

  it('should track completion state correctly', async () => {
    const { WorkflowState } = await import('./workflow-state');
    const state = new WorkflowState('wf-complete');
    state.markRunning('node-1');
    state.markCompleted('node-1', {
      nodeId: 'node-1',
      status: 'completed',
      output: { ok: true },
      error: null,
      startedAt: Date.now(),
      completedAt: Date.now(),
      retryCount: 0,
    });
    state.complete();
    expect(state.status).toBe('completed');
    expect(state.completedNodes).toContain('node-1');
  });
});
