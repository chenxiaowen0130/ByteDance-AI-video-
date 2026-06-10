import type { HistoryEntry } from './history-entry';
import type { HistoryState } from './history-state';
import type { HistoryPolicy } from './history-policy';
import type { ValidationResult } from '../validators/validation-result';
import { ok, fail } from '../validators/validation-result';

// ═══════════════════════════════════════════════════════════════
// Factory
// ═══════════════════════════════════════════════════════════════

/**
 * Creates a new, empty HistoryState.
 */
export function createHistoryState<T>(): HistoryState<T> {
  return { entries: [], cursor: -1 };
}

// ═══════════════════════════════════════════════════════════════
// Push
// ═══════════════════════════════════════════════════════════════

/**
 * Pushes a new entry onto the history, returning a NEW HistoryState.
 *
 * Rules:
 *  - If policy.truncateFutureOnPush is true, entries past the cursor
 *    are discarded before appending.
 *  - The new entry is appended after the cursor position.
 *  - If the total exceeds policy.maxEntries, the oldest entries
 *    are trimmed, and the cursor is adjusted to remain valid.
 *
 * The original state is never mutated.
 */
export function pushHistoryEntry<T>(
  state: HistoryState<T>,
  entry: HistoryEntry<T>,
  policy: HistoryPolicy,
): HistoryState<T> {
  let entries = [...state.entries];

  // Truncate future entries if policy requires it
  if (policy.truncateFutureOnPush && state.cursor >= 0 && state.cursor < entries.length - 1) {
    entries = entries.slice(0, state.cursor + 1);
  }

  // Append new entry
  entries.push(entry);
  let cursor = entries.length - 1;

  // Trim oldest entries if over max
  while (entries.length > policy.maxEntries) {
    entries.shift();
    cursor--;
  }

  // Clamp cursor to valid range
  if (cursor < -1) cursor = -1;
  if (cursor >= entries.length) cursor = entries.length - 1;

  return { entries, cursor };
}

// ═══════════════════════════════════════════════════════════════
// Undo / Redo
// ═══════════════════════════════════════════════════════════════

/**
 * Moves the cursor back by one, returning a NEW HistoryState.
 * If there is no previous entry (cursor <= 0), returns the state unchanged.
 */
export function undoHistory<T>(state: HistoryState<T>): HistoryState<T> {
  if (state.cursor <= 0) return state;
  return { entries: state.entries, cursor: state.cursor - 1 };
}

/**
 * Moves the cursor forward by one, returning a NEW HistoryState.
 * If there is no next entry (cursor >= entries.length - 1),
 * returns the state unchanged.
 */
export function redoHistory<T>(state: HistoryState<T>): HistoryState<T> {
  if (state.cursor >= state.entries.length - 1) return state;
  return { entries: state.entries, cursor: state.cursor + 1 };
}

// ═══════════════════════════════════════════════════════════════
// Queries
// ═══════════════════════════════════════════════════════════════

/**
 * Returns the current history entry, or undefined if the history is empty.
 */
export function getCurrentHistoryEntry<T>(
  state: HistoryState<T>,
): HistoryEntry<T> | undefined {
  if (state.cursor < 0 || state.cursor >= state.entries.length) return undefined;
  return state.entries[state.cursor];
}

/**
 * Returns true if undo is available (cursor > 0).
 */
export function canUndoHistory<T>(state: HistoryState<T>): boolean {
  return state.cursor > 0;
}

/**
 * Returns true if redo is available (cursor < last entry index).
 */
export function canRedoHistory<T>(state: HistoryState<T>): boolean {
  return state.cursor < state.entries.length - 1;
}

/**
 * Returns the total number of entries in the history.
 */
export function historySize<T>(state: HistoryState<T>): number {
  return state.entries.length;
}

// ═══════════════════════════════════════════════════════════════
// Validation
// ═══════════════════════════════════════════════════════════════

/**
 * Validates a HistoryState for internal consistency.
 *
 * Rules:
 *  - cursor must be -1 when empty, otherwise in [0, entries.length-1]
 *  - All entry sequences must be non-negative integers
 *  - Sequences should be non-decreasing (warning only, not an error)
 *  - Entry IDs must be non-empty strings
 */
export function validateHistoryState<T>(state: HistoryState<T>): ValidationResult {
  const errors: string[] = [];

  if (state.entries.length === 0) {
    if (state.cursor !== -1) {
      errors.push('cursor must be -1 when history is empty');
    }
  } else {
    if (state.cursor < 0 || state.cursor >= state.entries.length) {
      errors.push(`cursor ${state.cursor} is out of range [0, ${state.entries.length - 1}]`);
    }
  }

  let prevSeq = -1;
  for (let i = 0; i < state.entries.length; i++) {
    const entry = state.entries[i]!;
    if (typeof entry.id !== 'string' || entry.id.length === 0) {
      errors.push(`entries[${i}].id must be a non-empty string`);
    }
    if (typeof entry.sequence !== 'number' || !Number.isInteger(entry.sequence) || entry.sequence < 0) {
      errors.push(`entries[${i}].sequence must be a non-negative integer, got ${entry.sequence}`);
    }
    if (entry.sequence < prevSeq) {
      // Non-fatal: sequences should be monotonic but we don't enforce strictly
    }
    prevSeq = entry.sequence;
  }

  return errors.length === 0 ? ok() : fail(errors);
}
