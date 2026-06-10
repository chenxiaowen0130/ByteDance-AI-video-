/**
 * Tenant guard helpers — eliminate ~30 repeated tenant-verification blocks
 * across routes. Each function does getTenant → db.select → eq(tenantId) in one call.
 */

import type { Context } from 'hono';
import { db, scripts, projects, assets } from 'db';
import { and, eq } from 'drizzle-orm';
import { getTenant } from './tenant-context';

/**
 * Verify script ownership. Returns the script row or null (caller returns 404).
 * Usage:
 *   const script = await requireScriptOwnership(c, id);
 *   if (!script) return c.json({ error: 'Script not found' }, 404);
 */
export async function requireScriptOwnership(
  c: Context,
  scriptId: string,
): Promise<typeof scripts.$inferSelect | null> {
  const tenant = getTenant(c);
  if (!tenant) return null;
  const [row] = await db.select().from(scripts)
    .where(and(eq(scripts.id, scriptId), eq(scripts.tenantId, tenant.id)))
    .limit(1);
  return row ?? null;
}

/**
 * Verify project ownership. Returns the project row or null.
 */
export async function requireProjectOwnership(
  c: Context,
  projectId: string,
): Promise<typeof projects.$inferSelect | null> {
  const tenant = getTenant(c);
  if (!tenant) return null;
  const [row] = await db.select().from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.tenantId, tenant.id)))
    .limit(1);
  return row ?? null;
}

/**
 * Verify asset ownership. Returns the asset row or null.
 */
export async function requireAssetOwnership(
  c: Context,
  assetId: string,
): Promise<typeof assets.$inferSelect | null> {
  const tenant = getTenant(c);
  if (!tenant) return null;
  const [row] = await db.select().from(assets)
    .where(and(eq(assets.id, assetId), eq(assets.tenantId, tenant.id)))
    .limit(1);
  return row ?? null;
}

/**
 * Get the current tenant from context. Returns null if unauthenticated.
 * Route handlers should check for null and return 401.
 */
export { getTenant };
