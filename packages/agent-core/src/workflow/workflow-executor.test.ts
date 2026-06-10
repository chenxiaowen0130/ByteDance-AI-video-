import { describe, it, expect, vi } from 'vitest';
import { z } from 'zod';
import { WorkflowExecutor } from './workflow-executor';
import { WorkflowContext } from './workflow-context';
import type { WorkflowGraph } from './workflow-graph';
import type { WorkflowNode } from './workflow-node';

function makeNode(overrides: Partial<WorkflowNode> = {}): WorkflowNode {
  return {
    id: 'test-node',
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

function makeContext(): WorkflowContext {
  return new WorkflowContext('wf-test', {
    prompt: 'test prompt',
    productCategory: 'test',
    tone: 'professional',
    stylePreset: 'commercial',
    durationTarget: 15,
    targetAudience: 'general',
    sceneCount: 3,
  });
}

function makeGraph(nodes: WorkflowNode[], edges: WorkflowGraph['edges'] = [], entryPointId?: string): WorkflowGraph {
  return {
    id: 'test-graph',
    name: 'Test Workflow',
    description: 'A test workflow',
    entryPointId: entryPointId ?? nodes[0]?.id ?? 'root',
    nodes,
    edges,
  };
}

describe('WorkflowExecutor', () => {
  it('should execute a single-node graph successfully', async () => {
    const executor = new WorkflowExecutor();
    const node = makeNode({ id: 'node-1', inputKey: 'userInput' });
    const graph = makeGraph([node], [], 'node-1');
    const context = makeContext();

    const state = await executor.execute(graph, context);

    expect(state.status).toBe('completed');
    expect(state.completedNodes).toContain('node-1');
    expect(state.failedNodes).toHaveLength(0);
    expect(node.execute).toHaveBeenCalledOnce();
  });

  it('should execute nodes in topological order', async () => {
    const executor = new WorkflowExecutor();
    const executionOrder: string[] = [];

    const nodeA = makeNode({
      id: 'node-a',
      inputKey: 'userInput',
      outputKey: 'outputA',
      execute: vi.fn(async () => {
        executionOrder.push('a');
        return { result: 'a' };
      }),
    });
    const nodeB = makeNode({
      id: 'node-b',
      inputKey: 'outputA',
      outputKey: 'outputB',
      execute: vi.fn(async () => {
        executionOrder.push('b');
        return { result: 'b' };
      }),
    });

    const graph = makeGraph([nodeA, nodeB], [
      { id: 'edge-a-b', from: 'node-a', to: 'node-b', type: 'default' },
    ], 'node-b');

    const context = makeContext();
    const state = await executor.execute(graph, context);

    expect(executionOrder).toEqual(['a', 'b']);
    expect(state.completedNodes).toContain('node-a');
  });

  it('should retry failed nodes with exponential backoff', async () => {
    const executor = new WorkflowExecutor();
    let attempts = 0;
    const node = makeNode({
      id: 'failing-node',
      inputKey: 'userInput',
      execute: vi.fn(async () => {
        attempts++;
        if (attempts < 3) throw new Error('Temporary failure');
        return { result: 'recovered' };
      }),
    });

    const graph = makeGraph([node], [], 'failing-node');

    const context = makeContext();
    const state = await executor.execute(graph, context, { maxRetries: 3, retryDelayMs: 10 });

    expect(state.status).toBe('completed');
    expect(attempts).toBe(3);
    expect(state.completedNodes).toContain('failing-node');
  });

  it('should fail after exhausting retries', async () => {
    const executor = new WorkflowExecutor();
    const node = makeNode({
      id: 'perma-fail',
      inputKey: 'userInput',
      execute: vi.fn().mockRejectedValue(new Error('Permanent failure')),
    });

    const graph = makeGraph([node], [], 'perma-fail');

    const context = makeContext();
    const state = await executor.execute(graph, context, { maxRetries: 1, retryDelayMs: 10 });

    expect(state.failedNodes).toContain('perma-fail');
  });

  it('should skip nodes with unmet conditional edges', async () => {
    const executor = new WorkflowExecutor();
    const nodeA = makeNode({
      id: 'node-a',
      inputKey: 'userInput',
      outputKey: 'outputA',
      outputSchema: z.object({ result: z.string(), shouldSkip: z.boolean() }),
      execute: vi.fn().mockResolvedValue({ result: 'skip-me', shouldSkip: true }),
    });
    const nodeB = makeNode({
      id: 'node-b',
      inputKey: 'outputA',
      outputKey: 'outputB',
      inputSchema: z.object({ result: z.string(), shouldSkip: z.boolean().optional() }),
      execute: vi.fn().mockResolvedValue({ result: 'b' }),
    });

    const graph = makeGraph([nodeA, nodeB], [
      {
        id: 'edge-cond',
        from: 'node-a',
        to: 'node-b',
        type: 'conditional',
        condition: (output: unknown) => (output as { shouldSkip: boolean }).shouldSkip !== true,
      },
    ], 'node-b');

    const context = makeContext();
    const state = await executor.execute(graph, context);

    expect(nodeA.execute).toHaveBeenCalled();
    expect(nodeB.execute).not.toHaveBeenCalled();
    expect(state.skippedNodes).toContain('node-b');
  });

  it('should emit lifecycle events', async () => {
    const executor = new WorkflowExecutor();
    const events: string[] = [];

    // The emitter broadcasts all events to all listeners
    executor.eventEmitter.on((payload) => {
      events.push(payload.type);
    });

    const node = makeNode({ id: 'event-node', inputKey: 'userInput' });
    const graph = makeGraph([node], [], 'event-node');

    await executor.execute(graph, makeContext());

    expect(events).toContain('workflow.started');
    expect(events).toContain('node.started');
    expect(events).toContain('node.completed');
    expect(events).toContain('workflow.completed');
  });
});

describe('WorkflowContext', () => {
  it('should store and retrieve values by key', () => {
    const ctx = makeContext();
    ctx.set('customKey', { data: 'test' });
    expect(ctx.get('customKey')).toEqual({ data: 'test' });
  });

  it('should retrieve userInput by key', () => {
    const ctx = makeContext();
    const input = ctx.get('userInput');
    expect(input).toBeDefined();
    expect(input).toHaveProperty('prompt', 'test prompt');
    expect(input).toHaveProperty('productCategory', 'test');
  });

  it('should mirror set() to typed properties', () => {
    const ctx = makeContext();
    ctx.set('scriptOutput', { title: 'Test Script', scenes: [] });
    expect(ctx.scriptOutput).toEqual({ title: 'Test Script', scenes: [] });
    expect(ctx.get('scriptOutput')).toEqual({ title: 'Test Script', scenes: [] });
  });

  it('should produce a snapshot', () => {
    const ctx = makeContext();
    ctx.set('scriptOutput', { title: 'Snapshot Script', scenes: [] });
    const snap = ctx.snapshot();
    expect(snap.workflowId).toBe('wf-test');
    expect(snap.scriptOutput).toEqual({ title: 'Snapshot Script', scenes: [] });
  });
});
