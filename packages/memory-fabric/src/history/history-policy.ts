/**
 * HistoryPolicy — configuration for a snapshot history store.
 *
 * This is a PURE contract — no wall-clock, no I/O.
 */
export interface HistoryPolicy {
  /**
   * Maximum number of entries to retain.
   * When exceeded, the oldest entries are trimmed.
   * Must be >= 1.
   */
  readonly maxEntries: number;

  /**
   * When true, pushing a new entry after an undo discards
   * all future entries (those past the cursor).
   * This prevents branching and keeps history linear.
   */
  readonly truncateFutureOnPush: boolean;
}

/**
 * Default history policy: 50 entries, truncate future on push.
 */
export const HISTORY_POLICY_DEFAULT: HistoryPolicy = {
  maxEntries: 50,
  truncateFutureOnPush: true,
};
