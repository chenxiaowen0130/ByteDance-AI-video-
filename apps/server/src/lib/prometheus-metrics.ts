/**
 * Prometheus-formatted metrics — unified backend.
 *
 * All route files import `metrics` from this module. Counters and histograms
 * are backed by `prom-client`, so both `/metrics` (Prometheus scrape) and
 * `/api/health/metrics` (JSON snapshot) observe the same values.
 */

import { Counter, Histogram, Registry, type Counter as PCounter } from 'prom-client';

const registry = new Registry();
registry.setDefaultLabels({ app: 'aigc-server' });

// ── Counters ────────────────────────────────────────────────

const counters = new Map<string, PCounter<string>>();

function getOrCreateCounter(name: string): PCounter<string> {
  let counter = counters.get(name);
  if (!counter) {
    counter = new Counter({
      name: sanitize(name),
      help: `${name} counter`,
      registers: [registry],
    });
    counters.set(name, counter);
  }
  return counter;
}

export function inc(key: string, delta = 1): void {
  getOrCreateCounter(key).inc(delta);
}

export async function getCounterValue(key: string): Promise<number> {
  const metrics = await registry.getMetricsAsJSON();
  const sanitized = sanitize(key);
  for (const m of metrics) {
    if (m.name === sanitized && 'values' in m) {
      return (m.values[0] as { value: number }).value;
    }
  }
  return 0;
}

// ── Histograms ──────────────────────────────────────────────

const histograms = new Map<string, Histogram<string>>();

export function observeLatency(name: string, ms: number): void {
  let hist = histograms.get(name);
  if (!hist) {
    hist = new Histogram({
      name: sanitize(name),
      help: `${name} latency in ms`,
      buckets: [10, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 30000],
      registers: [registry],
    });
    histograms.set(name, hist);
  }
  hist.observe(ms);
}

// ── Helpers ─────────────────────────────────────────────────

function sanitize(name: string): string {
  return name.replace(/[^a-zA-Z0-9_]/g, '_');
}

const _startedAt = Date.now();

// ── Export ──────────────────────────────────────────────────

export async function getMetricsText(): Promise<string> {
  return registry.metrics();
}

export function snapshot() {
  return {
    uptimeMs: Date.now() - _startedAt,
    startedAt: _startedAt,
  };
}
