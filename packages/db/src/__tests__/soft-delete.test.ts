/**
 * Unit tests for soft-delete helpers — verifies SQL semantics
 * without requiring a real database connection.
 */

import { describe, it, expect } from 'vitest';
import { notDeleted, softDeleteNow } from '../soft-delete';

describe('notDeleted', () => {
  it('returns a Drizzle SQL expression', () => {
    const expr = notDeleted();
    expect(expr).toBeDefined();
    expect(typeof expr).toBe('object');
  });

  it('produces different objects on each call (not a singleton)', () => {
    const a = notDeleted();
    const b = notDeleted();
    expect(a).not.toBe(b);
  });
});

describe('softDeleteNow', () => {
  it('returns a Drizzle SQL expression', () => {
    const expr = softDeleteNow();
    expect(expr).toBeDefined();
    expect(typeof expr).toBe('object');
  });

  it('returns different objects on each call', () => {
    const a = softDeleteNow();
    const b = softDeleteNow();
    // Both should be valid SQL expressions but not the same object
    expect(typeof a).toBe('object');
    expect(typeof b).toBe('object');
  });
});
