// Lightweight metrics stub for the prompt-registry package.
// When used from the server, the server's metrics module is preferred.
// This avoids making prompt-registry depend on the server.

const _counters: Record<string, number> = {};

export function inc(key: string, delta = 1): void {
  _counters[key] = (_counters[key] ?? 0) + delta;
}

export function get(key: string): number {
  return _counters[key] ?? 0;
}
