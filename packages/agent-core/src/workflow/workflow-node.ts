import { z } from 'zod';
import type { WorkflowContext } from './workflow-context';

/**
 * A WorkflowNode is a single processing step in the AI video workflow.
 * Each node has a typed input and output validated by zod schemas.
 *
 * Nodes declare their inputKey / outputKey so the executor can
 * read/write the context generically without hardcoded node-type switch-cases.
 */
export interface WorkflowNode<I = unknown, O = unknown> {
  readonly id: string;
  readonly type: string;
  readonly description: string;
  readonly inputSchema: z.ZodType<I>;
  readonly outputSchema: z.ZodType<O>;

  /**
   * Key used to read this node's input from WorkflowContext.
   * The executor calls `context.get(inputKey)` before invoking execute().
   */
  readonly inputKey: string;

  /**
   * Key used to write this node's output into WorkflowContext.
   * The executor calls `context.set(outputKey, output)` after execute() succeeds.
   */
  readonly outputKey: string;

  execute(input: I, context: WorkflowContext): Promise<O>;
}

/**
 * Node execution result wrapping the output or error.
 */
export interface NodeResult<O = unknown> {
  nodeId: string;
  status: 'completed' | 'failed' | 'skipped';
  output: O | null;
  error: Error | null;
  startedAt: number;
  completedAt: number;
  retryCount: number;
}
