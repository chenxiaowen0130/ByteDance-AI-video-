/**
 * Soft-delete helpers for Drizzle ORM.
 *
 * All tables have a `deleted_at` column (NULL = active, TIMESTAMP = deleted).
 * Queries should add `.where(notDeleted())` to exclude soft-deleted rows.
 */

import { isNull, sql } from 'drizzle-orm';

/** WHERE clause fragment that excludes soft-deleted rows */
export function notDeleted() {
  return isNull(sql`deleted_at`);
}

/** SQL expression returning current epoch ms — use in .set({ deletedAt: softDeleteNow() }) */
export function softDeleteNow() {
  return sql`extract(epoch from now())::bigint * 1000`;
}
