import type { MiddlewareHandler } from 'hono';
import { db, tenants, users } from 'db';
import { eq } from 'drizzle-orm';
import type { TenantContext } from '../lib/tenant-context';

// Extend Hono's ContextVariableMap so c.get('tenant') is typed
declare module 'hono' {
  interface ContextVariableMap {
    tenant: TenantContext | null;
  }
}

/**
 * Tenant middleware — ensures every authenticated request has a tenant context.
 *
 * Design:
 *  - Reads userId from auth context (set by authMiddleware)
 *  - Looks up the user's tenantId
 *  - If no tenant exists, auto-creates a personal tenant for the user
 *  - Sets `c.set('tenant', { id, plan, ... })` for downstream access
 */
export const tenantMiddleware: MiddlewareHandler = async (c, next) => {
  const auth = c.get('auth');
  if (!auth?.userId || auth.userId === 'anonymous') {
    await next();
    return;
  }

  // Single query: get both tenantId and email to avoid N+1
  const userRows = await db
    .select({ tenantId: users.tenantId, email: users.email })
    .from(users)
    .where(eq(users.id, auth.userId))
    .limit(1);

  let tenantId = userRows[0]?.tenantId ?? null;

  // Auto-create a personal tenant for users without one
  if (!tenantId) {
    const newTenantId = `ten_${auth.userId}`;
    const email = userRows[0]?.email;

    try {
      await db.insert(tenants).values({
        id: newTenantId,
        name: email?.split('@')[0] ?? 'My Workspace',
        slug: newTenantId,
        plan: 'free',
      });
      await db.update(users)
        .set({ tenantId: newTenantId })
        .where(eq(users.id, auth.userId));
      tenantId = newTenantId;
    } catch (err: unknown) {
      // Only swallow unique-constraint violations (duplicate insert race).
      // Re-throw any other DB errors so they aren't silently lost.
      const msg = err instanceof Error ? err.message : String(err);
      const isDuplicate = msg.includes('UNIQUE') || msg.includes('SQLITE_CONSTRAINT') || msg.includes('duplicate');
      if (!isDuplicate) throw err;

      // Race condition: another request already created the tenant — fetch it
      const existing = await db
        .select({ id: tenants.id })
        .from(tenants)
        .where(eq(tenants.id, newTenantId))
        .limit(1);
      if (existing[0]) {
        tenantId = existing[0].id;
        await db.update(users)
          .set({ tenantId })
          .where(eq(users.id, auth.userId));
      }
    }
  }

  // Fetch full tenant info
  const tenantRows = await db
    .select()
    .from(tenants)
    .where(eq(tenants.id, tenantId!))
    .limit(1);

  const tenant = tenantRows[0] ?? null;

  c.set('tenant', tenant ? {
    id: tenant.id,
    plan: tenant.plan,
    quotaProjects: tenant.quotaProjects,
    quotaVideosPerMonth: tenant.quotaVideosPerMonth,
    quotaStorageMb: tenant.quotaStorageMb,
  } : null);

  await next();
};
