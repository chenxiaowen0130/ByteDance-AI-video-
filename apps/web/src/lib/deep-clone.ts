/**
 * Deep clone utility — uses structuredClone() when available (Node 17+, all modern browsers),
 * falls back to JSON.parse(JSON.stringify()) for legacy environments.
 *
 * structuredClone is:
 *   - Faster (~2-3x in benchmarks)
 *   - Preserves Date, Map, Set, RegExp, ArrayBuffer, undefined
 *   - Handles circular references (throws instead of infinite loop)
 */

export function deepClone<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value));
}
