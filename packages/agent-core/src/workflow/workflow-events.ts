/**
 * Typed workflow event names and payloads.
 * Events are emitted by the workflow executor and can be consumed by
 * monitoring, logging, or UI components.
 */

export type WorkflowEventPayload =
  | { type: 'workflow.started'; workflowId: string }
  | { type: 'workflow.completed'; workflowId: string; duration: number }
  | { type: 'workflow.failed'; workflowId: string; error: string }
  | { type: 'node.started'; workflowId: string; nodeId: string; nodeType: string }
  | { type: 'node.completed'; workflowId: string; nodeId: string; nodeType: string; duration: number }
  | { type: 'node.failed'; workflowId: string; nodeId: string; nodeType: string; error: string; retryCount: number }
  | { type: 'node.skipped'; workflowId: string; nodeId: string; nodeType: string; reason: string }
  | { type: 'render.started'; workflowId: string; outputPath: string }
  | { type: 'render.completed'; workflowId: string; outputPath: string; duration: number }
  | { type: 'llm.request'; workflowId: string; nodeId: string; model: string }
  | { type: 'llm.response'; workflowId: string; nodeId: string; model: string; latencyMs: number };

export type WorkflowEventListener = (payload: WorkflowEventPayload) => void;

/**
 * Simple typed event emitter for workflow events.
 */
export class WorkflowEventEmitter {
  private listeners = new Set<WorkflowEventListener>();

  on(listener: WorkflowEventListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(payload: WorkflowEventPayload): void {
    for (const listener of this.listeners) {
      try {
        listener(payload);
      } catch {
        // Swallow listener errors to avoid breaking the workflow
      }
    }
  }

  removeAll(): void {
    this.listeners.clear();
  }
}
