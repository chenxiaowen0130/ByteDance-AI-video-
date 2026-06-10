import type { Context } from 'hono';

export interface TenantContext {
  id: string;
  plan: string;
  quotaProjects: number;
  quotaVideosPerMonth: number;
  quotaStorageMb: number;
}

/**
 * Get the current tenant from a Hono request context.
 * Returns null for unauthenticated/anonymous requests.
 */
export function getTenant(c: Context): TenantContext | null {
  return c.get('tenant') ?? null;
}

/**
 * Require a tenant context — throws if the request is not associated with a tenant.
 */
export function requireTenant(c: Context): TenantContext {
  const tenant = getTenant(c);
  if (!tenant) {
    throw new Error('Tenant context required but not found');
  }
  return tenant;
}
