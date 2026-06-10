/**
 * withRetry — wraps an async LLM call with exponential backoff retry.
 *
 * Usage:
 *   const result = await withRetry(() => llm.complete(request), { maxRetries: 2 });
 *
 * Delegates pure retry math to execution-law (computeRetryDelay / canRetry).
 */

import { computeRetryDelay, canRetry } from 'execution-law';
import type { RetryLaw } from 'execution-law';

export interface RetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  /** Retry only on these error types; default: retry all */
  retryOn?: (error: unknown) => boolean;
}

const DEFAULT_RETRY_OPTIONS: Required<Omit<RetryOptions, 'retryOn'>> = {
  maxRetries: 2,
  baseDelayMs: 1000,
  maxDelayMs: 16_000,
};

/** Build a RetryLaw from RetryOptions for delegation to execution-law. */
function toRetryLaw(opts: Required<Omit<RetryOptions, 'retryOn'>>): RetryLaw {
  return {
    strategy: 'exponential',
    baseDelayMs: opts.baseDelayMs,
    maxDelayMs: opts.maxDelayMs,
    maxAttempts: opts.maxRetries + 1, // maxRetries=2 → 3 total attempts
    jitterMode: 'none',
  };
}

/**
 * Execute `fn` with retry on failure. Uses exponential backoff:
 * attempt 0 → immediate, attempt 1 → 1s delay, attempt 2 → 4s delay, attempt 3 → 16s (capped)
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  opts: RetryOptions = {},
): Promise<T> {
  const merged = { ...DEFAULT_RETRY_OPTIONS, ...opts };
  const shouldRetry = opts.retryOn ?? (() => true);
  const law = toRetryLaw(merged);

  let lastError: unknown;

  for (let attempt = 0; attempt <= merged.maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (!canRetry(law, attempt) || !shouldRetry(err)) {
        throw err;
      }
      const delay = computeRetryDelay(law, attempt);
      console.warn(
        `[LLM] Retry attempt ${attempt + 1}/${merged.maxRetries} after ${delay}ms:`,
        err instanceof Error ? err.message : String(err),
      );
      await new Promise((r) => setTimeout(r, delay));
    }
  }

  throw lastError;
}
