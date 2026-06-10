/**
 * Runtime constructors for the Result<T, E> type defined in ./types.ts.
 *
 * These are pure functions — they return plain objects with no side effects.
 * Previously in packages/types/src/index.ts (merged v18b).
 */
export function Ok<T>(value: T): { ok: true; value: T } {
  return { ok: true, value };
}

export function Err<E>(error: E): { ok: false; error: E } {
  return { ok: false, error };
}
