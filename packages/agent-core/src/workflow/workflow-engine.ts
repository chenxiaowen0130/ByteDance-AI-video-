import type { WorkflowGraph } from './workflow-graph';
import type { UserInput } from '../types/workflow-types';
import { WorkflowContext } from './workflow-context';
import { WorkflowExecutor } from './workflow-executor';
import { WorkflowState } from './workflow-state';

let workflowIdCounter = 0;
function createWorkflowId(): string {
  workflowIdCounter++;
  return `wf-${Date.now()}-${workflowIdCounter}`;
}

/**
 * Main workflow engine.
 * Entry point for executing a media generation workflow.
 *
 * Usage:
 *   const engine = new WorkflowEngine();
 *   const state = await engine.run(myGraph, userInput);
 */
export class WorkflowEngine {
  private executor = new WorkflowExecutor();

  get events() {
    return this.executor.eventEmitter;
  }

  /**
   * Executes a workflow graph with the given user input.
   * Returns the final WorkflowState containing all node results.
   */
  async run(
    graph: WorkflowGraph,
    userInput: UserInput,
    correlationId?: string,
  ): Promise<WorkflowState> {
    const workflowId = createWorkflowId();
    const context = new WorkflowContext(workflowId, userInput, correlationId);

    const state = await this.executor.execute(graph, context);
    return state;
  }

  /**
   * Returns a summary of the workflow results for display/demo purposes.
   */
  getResultSummary(state: WorkflowState): Record<string, unknown> {
    return {
      workflowId: state.workflowId,
      status: state.status,
      duration: state.duration(),
      completedNodes: state.completedNodes,
      failedNodes: state.failedNodes,
      skippedNodes: state.skippedNodes,
      error: state.error?.message ?? null,
    };
  }
}
