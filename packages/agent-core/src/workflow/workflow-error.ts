/**
 * Typed error classes for workflow execution.
 */

export class WorkflowError extends Error {
  constructor(
    message: string,
    public readonly workflowId: string,
    public readonly nodeId: string | null = null,
  ) {
    super(message);
    this.name = 'WorkflowError';
  }
}

export class NodeExecutionError extends WorkflowError {
  constructor(
    message: string,
    workflowId: string,
    nodeId: string,
    public readonly retryable: boolean = true,
  ) {
    super(message, workflowId, nodeId);
    this.name = 'NodeExecutionError';
  }
}

export class SchemaValidationError extends WorkflowError {
  constructor(
    message: string,
    workflowId: string,
    nodeId: string,
    public readonly zodError: unknown,
  ) {
    super(message, workflowId, nodeId);
    this.name = 'SchemaValidationError';
  }
}

export class LLMError extends WorkflowError {
  constructor(
    message: string,
    workflowId: string,
    nodeId: string,
    public readonly statusCode: number | null = null,
    public readonly retryable: boolean = true,
  ) {
    super(message, workflowId, nodeId);
    this.name = 'LLMError';
  }
}
