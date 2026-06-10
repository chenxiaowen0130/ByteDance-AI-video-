import type { MiddlewareHandler } from 'hono';
import { db, usageRecords } from 'db';
import { eq, and, sql } from 'drizzle-orm';
import { getTenant } from '../lib/tenant-context';

/**
 * Usage tracking middleware — records API usage and enforces quotas.
 *
 * Records each request as a usage event and checks against the tenant's
 * plan limits. For performance, the current period's counts are fetched
 * from the database (can be cached in Redis for production).
 */

/** Gets the current YYYY-MM period string. */
function currentPeriod(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export interface QuotaCheck {
  allowed: boolean;
  current: number;
  limit: number;
  metric: string;
}

/**
 * Check if the tenant has exceeded their quota for a given metric.
 */
export async function checkQuota(tenantId: string, metric: string): Promise<QuotaCheck> {
  const tenantRows = await db
    .select({
      quotaVideosPerMonth: sql<number>`COALESCE(tenants.quota_videos_per_month, 3)`.mapWith(Number),
      quotaProjects: sql<number>`COALESCE(tenants.quota_projects, 1)`.mapWith(Number),
    })
    .from(sql`tenants`)
    .where(eq(sql`tenants.id`, tenantId))
    .limit(1);

  const limitMap: Record<string, number> = {
    video_generated: tenantRows[0]?.quotaVideosPerMonth ?? 3,
    script_generated: tenantRows[0]?.quotaVideosPerMonth ?? 3,
    project_created: tenantRows[0]?.quotaProjects ?? 1,
  };

  const limit = limitMap[metric] ?? 100;
  if (limit === -1) return { allowed: true, current: 0, limit: -1, metric }; // unlimited

  const period = currentPeriod();
  const rows = await db
    .select({ total: sql<number>`COALESCE(SUM(amount), 0)`.mapWith(Number) })
    .from(usageRecords)
    .where(
      and(
        eq(usageRecords.tenantId, tenantId),
        eq(usageRecords.metric, metric),
        eq(usageRecords.period, period),
      ),
    );

  const current = rows[0]?.total ?? 0;
  return { allowed: current < limit, current, limit, metric };
}

/**
 * Record a usage event for a tenant/user.
 */
export async function recordUsage(
  tenantId: string,
  userId: string,
  metric: string,
  amount = 1,
  metadata: Record<string, unknown> = {},
): Promise<void> {
  const id = `usage_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  await db.insert(usageRecords).values({
    id,
    tenantId,
    userId,
    metric,
    amount,
    metadata: JSON.stringify(metadata),
    period: currentPeriod(),
  } as never);
}

/**
 * Middleware factory: tracks video generation usage.
 * Attach to POST routes that generate videos.
 */
export function withUsageTracking(metric: string): MiddlewareHandler {
  return async (c, next) => {
    await next();

    // Only track successful requests (2xx)
    if (c.res.status < 200 || c.res.status >= 300) return;

    const tenant = getTenant(c);
    const auth = c.get('auth');
    if (!tenant || !auth?.userId) return;

    // Record usage in the background (don't block the response)
    recordUsage(tenant.id, auth.userId, metric).catch(() => {
      // Silent failure — usage tracking is non-critical
    });
  };
}

/**
 * Middleware factory: enforces quota before processing.
 * Returns 429 if exceeded.
 */
export function withQuotaEnforcement(metric: string): MiddlewareHandler {
  return async (c, next) => {
    const tenant = getTenant(c);
    if (!tenant) {
      await next();
      return;
    }

    const check = await checkQuota(tenant.id, metric);
    if (!check.allowed) {
      return c.json({
        error: 'quota_exceeded',
        message: `You've reached your ${metric} limit (${check.current}/${check.limit}). Upgrade your plan to continue.`,
        current: check.current,
        limit: check.limit,
        metric: check.metric,
      }, 429);
    }

    await next();
  };
}
