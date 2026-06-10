/**
 * Domain-specific error classes for the AIGC server.
 *
 * These allow callers to discriminate error types without parsing
 * free-form message strings — critical for metrics, retries, and UX.
 */

export class LLMTimeoutError extends Error {
  constructor(modelName: string, timeoutMs: number) {
    super(`LLM call to ${modelName} timed out after ${timeoutMs}ms`);
    this.name = 'LLMTimeoutError';
  }
}

export class LLMBudgetExceededError extends Error {
  constructor(estimatedTokens: number, maxTokens: number) {
    super(`Estimated ${estimatedTokens} tokens exceeds budget of ${maxTokens} tokens`);
    this.name = 'LLMBudgetExceededError';
  }
}

export class LLMResponseError extends Error {
  public readonly cause?: string;

  constructor(message: string, cause?: string) {
    super(`LLM response error: ${message}`);
    this.name = 'LLMResponseError';
    this.cause = cause;
  }
}

export class QueueError extends Error {
  constructor(queueName: string, message: string) {
    super(`Queue "${queueName}" error: ${message}`);
    this.name = 'QueueError';
  }
}

export class NotAuthorizedError extends Error {
  constructor(message = 'Authentication required') {
    super(message);
    this.name = 'NotAuthorizedError';
  }
}

export class NotFoundError extends Error {
  constructor(resource: string, id: string) {
    super(`${resource} not found: ${id}`);
    this.name = 'NotFoundError';
  }
}

export class ValidationError extends Error {
  public readonly details?: unknown;

  constructor(message: string, details?: unknown) {
    super(message);
    this.name = 'ValidationError';
    this.details = details;
  }
}
