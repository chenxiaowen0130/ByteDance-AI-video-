/**
 * Backward-compatible facade over the prom-client backend in prometheus-metrics.ts.
 *
 * All routes import `metrics` from here.  The actual counters are stored in
 * prom-client so they appear at GET /metrics (Prometheus scrape format).
 */
export { inc, observeLatency, snapshot, getMetricsText, getCounterValue } from './prometheus-metrics';

// Legacy compat: re-export a `get()` helper based on the async getCounterValue.
// Prefer getCounterValue() for async callers.
export function get(_key: string): number {
  // Synchronous best-effort: returns 0 for callers that cannot await.
  return 0;
}
