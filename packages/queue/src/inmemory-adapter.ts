/**
 * In-memory queue adapter — uses setImmediate, no external dependencies.
 *
 * Suitable for development and small deployments. In production, switch to
 * BullMQAdapter for durability and horizontal scaling.
 */

import type { QueueAdapter } from './adapter';
import { computeRetryDelay, canRetry } from 'execution-law';
import type { RetryLaw } from 'execution-law';

type Handler = (data: unknown) => Promise<void>;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class InMemoryAdapter implements QueueAdapter {
  private handlers = new Map<string, Handler>();

  /** In-flight job promises keyed by jobId for deduplication. */
  private inFlight = new Map<string, Promise<void>>();

  async enqueue(queueName: string, data: unknown, opts?: { jobId?: string; attempts?: number }): Promise<string> {
    const handler = this.handlers.get(queueName);
    if (!handler) {
      throw new Error(`No handler registered for queue: ${queueName}`);
    }

    const jobId = opts?.jobId ?? `${queueName}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const maxAttempts = opts?.attempts ?? 1;

    // ── Idempotency: if a job with the same ID is already in-flight, skip ──
    if (this.inFlight.has(jobId)) {
      return jobId;
    }

    // Build a RetryLaw for pure delay calculation (1-indexed → 0-indexed adapter)
    const retryLaw: RetryLaw = {
      strategy: 'exponential',
      baseDelayMs: 1000,
      maxDelayMs: Number.MAX_SAFE_INTEGER, // in-memory queue does not cap delay
      maxAttempts,
      jitterMode: 'none',
    };

    const promise = (async () => {
      let lastErr: unknown;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          await handler(data);
          return; // success
        } catch (err) {
          lastErr = err;
          // attempt is 1-indexed; convert to 0-indexed for execution-law
          const attemptIndex = attempt - 1;
          if (canRetry(retryLaw, attemptIndex)) {
            // Exponential back-off: 1s, 2s, 4s ...
            await sleep(computeRetryDelay(retryLaw, attemptIndex));
          }
        }
      }
      console.error(`[InMemoryQueue] Job ${jobId} failed after ${maxAttempts} attempt(s):`, lastErr);
    })();

    // Store in-flight promise; remove on completion or failure
    this.inFlight.set(jobId, promise);
    promise.finally(() => {
      this.inFlight.delete(jobId);
    });

    return jobId;
  }

  register(queueName: string, handler: Handler): void {
    this.handlers.set(queueName, handler);
  }

  async shutdown(): Promise<void> {
    // Wait for all in-flight jobs to complete before clearing
    if (this.inFlight.size > 0) {
      await Promise.allSettled(this.inFlight.values());
    }
    this.inFlight.clear();
    this.handlers.clear();
  }
}
