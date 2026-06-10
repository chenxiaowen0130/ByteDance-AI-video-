import type { WorkflowGraph } from './workflow-graph';
import type { WorkflowNode, NodeResult } from './workflow-node';
import type { WorkflowEdge } from './workflow-edge';
import { WorkflowContext } from './workflow-context';
import { WorkflowState } from './workflow-state';
import { WorkflowEventEmitter } from './workflow-events';
import { topologicalSort } from './workflow-graph';
import { WorkflowError } from './workflow-error';
import { computeRetryDelay, canRetry } from 'execution-law';
import type { RetryLaw } from 'execution-law';

export interface WorkflowExecutionOptions {
  maxRetries?: number;
  retryDelayMs?: number;
}

/**
 * Executes a WorkflowGraph by traversing nodes in topological order,
 * respecting edge conditions and retry logic.
 *
 * NOT a generic DAG executor — designed for media workflow where:
 *  - Nodes write their output to a shared WorkflowContext
 *  - Conditional edges allow skipping nodes based on prior output
 *  - Retry edges handle LLM failures with backoff
 *  - Events are emitted for every state transition
 */
export class WorkflowExecutor {
  private events = new WorkflowEventEmitter();

  get eventEmitter(): WorkflowEventEmitter {
    return this.events;
  }

  async execute(
    graph: WorkflowGraph,
    context: WorkflowContext,
    options: WorkflowExecutionOptions = {},
  ): Promise<WorkflowState> {
    const state = new WorkflowState(context.workflowId);
    const nodeMap = new Map<string, WorkflowNode>(graph.nodes.map((n) => [n.id, n]));

    // Build edge lookup (deduplicated — previous code double-inserted)
    const edgeMap = new Map<string, WorkflowEdge[]>();
    for (const edge of graph.edges) {
      const edges = edgeMap.get(edge.from) ?? [];
      edges.push(edge);
      edgeMap.set(edge.from, edges);
    }

    // Compute execution levels: nodes at the same level have no mutual dependencies
    // and can be executed in parallel.
    const levels = this.computeLevels(graph);

    this.events.emit({ type: 'workflow.started', workflowId: context.workflowId });

    for (const levelNodes of levels) {
      if (state.status === 'failed') break;

      // Execute all nodes at this level in parallel
      await Promise.allSettled(
        levelNodes.map(async (nodeId) => {
          if (state.status === 'failed') return;

          const node = nodeMap.get(nodeId);
          if (!node) {
            state.fail(new WorkflowError(`Node "${nodeId}" not found`, context.workflowId, nodeId));
            return;
          }

          // Check if this node should be skipped due to conditional edges
          const incomingEdges = graph.edges.filter((e) => e.to === nodeId);
          let shouldSkip = false;

          for (const incoming of incomingEdges) {
            if (incoming.type === 'conditional' && incoming.condition) {
              const sourceResult = state.nodeResults.get(incoming.from);
              if (sourceResult?.output !== undefined && !incoming.condition(sourceResult.output)) {
                shouldSkip = true;
                break;
              }
            }
          }

          if (shouldSkip) {
            const skipResult: NodeResult = {
              nodeId,
              status: 'skipped',
              output: null,
              error: null,
              startedAt: Date.now(),
              completedAt: Date.now(),
              retryCount: 0,
            };
            state.markSkipped(nodeId, skipResult);
            this.events.emit({
              type: 'node.skipped',
              workflowId: context.workflowId,
              nodeId,
              nodeType: node.type,
              reason: 'Conditional edge condition not met',
            });
            return;
          }

          // Execute the node (with retry support)
          await this.executeNode(node, context, state, options);
        }),
      );
    }

    // Finalize
    if (state.failedNodes.length > 0 && state.status !== 'failed') {
      state.fail(new WorkflowError('Workflow completed with node failures', context.workflowId));
    } else if (state.status !== 'failed') {
      state.complete();
      this.events.emit({
        type: 'workflow.completed',
        workflowId: context.workflowId,
        duration: state.duration(),
      });
    } else {
      this.events.emit({
        type: 'workflow.failed',
        workflowId: context.workflowId,
        error: state.error?.message ?? 'Unknown error',
      });
    }

    return state;
  }

  /**
   * Groups nodes into execution levels based on dependency depth.
   * Nodes at level 0 have no dependencies; nodes at level N depend only on
   * nodes at levels < N.  Nodes at the same level can be executed in parallel.
   */
  private computeLevels(graph: WorkflowGraph): string[][] {
    const order = topologicalSort(graph);
    const nodeLevelMap = new Map<string, number>();

    for (const nodeId of order) {
      const deps = graph.edges.filter((e) => e.to === nodeId).map((e) => e.from);
      if (deps.length === 0) {
        nodeLevelMap.set(nodeId, 0);
      } else {
        const maxDepLevel = Math.max(...deps.map((d) => nodeLevelMap.get(d) ?? 0));
        nodeLevelMap.set(nodeId, maxDepLevel + 1);
      }
    }

    const maxLevel = nodeLevelMap.size === 0 ? -1 : Math.max(...nodeLevelMap.values());
    const levels: string[][] = Array.from({ length: maxLevel + 1 }, () => []);
    for (const [nodeId, level] of nodeLevelMap) {
      levels[level].push(nodeId);
    }
    return levels;
  }

  private async executeNode(
    node: WorkflowNode,
    context: WorkflowContext,
    state: WorkflowState,
    options: WorkflowExecutionOptions,
  ): Promise<void> {
    const maxRetries = options.maxRetries ?? 2;
    const baseDelay = options.retryDelayMs ?? 1000;

    // Build a RetryLaw for pure delay calculation
    const retryLaw: RetryLaw = {
      strategy: 'exponential',
      baseDelayMs: baseDelay,
      maxDelayMs: Number.MAX_SAFE_INTEGER, // workflow executor does not cap delay
      maxAttempts: maxRetries + 1,
      jitterMode: 'none',
    };

    let lastError: Error | null = null;

    // Determine input: from context based on node type
    const nodeInput = this.resolveNodeInput(node, context);

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const startedAt = Date.now();
      state.markRunning(node.id);

      this.events.emit({
        type: 'node.started',
        workflowId: context.workflowId,
        nodeId: node.id,
        nodeType: node.type,
      });

      try {
        // Validate input
        const parsedInput = node.inputSchema.parse(nodeInput);

        // Execute
        const output = await node.execute(parsedInput, context);

        // Validate output
        const parsedOutput = node.outputSchema.parse(output);

        // Store result in context
        this.storeNodeOutput(node, context, parsedOutput);

        const completedAt = Date.now();
        const result: NodeResult = {
          nodeId: node.id,
          status: 'completed',
          output: parsedOutput,
          error: null,
          startedAt,
          completedAt,
          retryCount: attempt,
        };
        state.markCompleted(node.id, result);

        this.events.emit({
          type: 'node.completed',
          workflowId: context.workflowId,
          nodeId: node.id,
          nodeType: node.type,
          duration: completedAt - startedAt,
        });

        return; // Success
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        state.incrementRetry(node.id);

        if (canRetry(retryLaw, attempt)) {
          const delay = computeRetryDelay(retryLaw, attempt);
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
      }
    }

    // All retries exhausted
    const result: NodeResult = {
      nodeId: node.id,
      status: 'failed',
      output: null,
      error: lastError,
      startedAt: Date.now(),
      completedAt: Date.now(),
      retryCount: state.getRetryCount(node.id),
    };
    state.markFailed(node.id, result);

    this.events.emit({
      type: 'node.failed',
      workflowId: context.workflowId,
      nodeId: node.id,
      nodeType: node.type,
      error: lastError?.message ?? 'Unknown error',
      retryCount: state.getRetryCount(node.id),
    });
  }

  private resolveNodeInput(node: WorkflowNode, context: WorkflowContext): unknown {
    if (node.inputKey) {
      return context.get(node.inputKey) ?? {};
    }
    return {};
  }

  private storeNodeOutput(node: WorkflowNode, context: WorkflowContext, output: unknown): void {
    if (node.outputKey) {
      context.set(node.outputKey, output);
    }
  }
}
