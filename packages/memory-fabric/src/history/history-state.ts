import type { HistoryEntry } from './history-entry';

/**
 * HistoryState — an immutable snapshot of a history store at a point in time.
 *
 * The cursor points to the "current" entry. When no entries exist,
 * cursor is -1. When entries exist, cursor is in [0, entries.length-1].
 *
 * Generic over T (the stored value type).
 */
export interface HistoryState<T> {
  /** All history entries in order (oldest first). */
  readonly entries: readonly HistoryEntry<T>[];

  /**
   * Index of the current entry.
   * -1 when the history is empty.
   * 0..entries.length-1 when entries exist.
   */
  readonly cursor: number;
}
