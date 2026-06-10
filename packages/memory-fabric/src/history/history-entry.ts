/**
 * HistoryEntry — a single immutable entry in a snapshot history.
 *
 * Generic over T (the stored value type). Entries carry a monotonic
 * sequence number for ordering and optional labels for categorization.
 *
 * This is a PURE contract — no wall-clock, no I/O, no randomness.
 */
export interface HistoryEntry<T> {
  /** Unique identifier for this entry. */
  readonly id: string;

  /** The stored value at this point in history. */
  readonly value: T;

  /**
   * Monotonic sequence number.
   * Higher values indicate later entries. Callers are responsible
   * for generating monotonic sequences — this contract only validates
   * that they are non-negative integers.
   */
  readonly sequence: number;

  /** Optional human-readable labels for this entry. */
  readonly labels?: readonly string[];
}
