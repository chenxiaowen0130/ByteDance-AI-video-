/**
 * Simple circuit breaker for LLM API calls.
 *
 * After `failureThreshold` consecutive failures, the circuit opens and
 * fast-fails subsequent requests for `resetTimeoutMs`. This prevents
 * cascading timeouts when the external LLM service is degraded.
 *
 * For production, consider swapping for `opossum` which adds half-open
 * probing, fallback functions, and event emitters.
 */

import { logger } from './logger';
import * as metrics from './metrics';

type CircuitState = 'closed' | 'open' | 'half-open';

interface CircuitBreakerOpts {
  failureThreshold?: number;
  resetTimeoutMs?: number;
  name: string;
}

export class CircuitBreaker {
  private state: CircuitState = 'closed';
  private failureCount = 0;
  private openedAt = 0;
  private failureThreshold: number;
  private resetTimeoutMs: number;
  private name: string;

  constructor(opts: CircuitBreakerOpts) {
    this.name = opts.name;
    this.failureThreshold = opts.failureThreshold ?? 5;
    this.resetTimeoutMs = opts.resetTimeoutMs ?? 30_000;
  }

  async exec<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === 'open') {
      if (Date.now() - this.openedAt > this.resetTimeoutMs) {
        this.state = 'half-open';
        logger.info({ circuit: this.name }, 'Circuit breaker half-open — probing');
      } else {
        metrics.inc('circuit_breaker_rejected');
        throw new CircuitOpenError(this.name);
      }
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (err) {
      this.onFailure();
      throw err;
    }
  }

  private onSuccess(): void {
    this.failureCount = 0;
    this.state = 'closed';
  }

  private onFailure(): void {
    this.failureCount++;
    metrics.inc('circuit_breaker_failures');
    if (this.failureCount >= this.failureThreshold) {
      this.state = 'open';
      this.openedAt = Date.now();
      logger.warn({ circuit: this.name, failures: this.failureCount }, 'Circuit breaker opened');
    }
  }
}

export class CircuitOpenError extends Error {
  constructor(circuit: string) {
    super(`Circuit breaker open for ${circuit} — LLM service unavailable`);
    this.name = 'CircuitOpenError';
  }
}

// ── Pre-configured breakers ────────────────────────────────

export const llmCircuitBreaker = new CircuitBreaker({
  name: 'volcengine-llm',
  failureThreshold: 5,
  resetTimeoutMs: 30_000,
});
