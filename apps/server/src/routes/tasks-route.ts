import { Hono } from 'hono';
import { db, scripts, ttsJobs, renderJobs, clipPlans } from 'db';
import { eq, desc } from 'drizzle-orm';
import { getTenant } from '../lib/tenant-context';

export const tasksRoute = new Hono();

// GET /api/tasks/progress?limit=10
// Returns recent jobs from all task types for the current tenant's progress panel.
tasksRoute.get('/progress', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);

  const limit = Math.min(parseInt(c.req.query('limit') ?? '10', 10), 50);

  const [recentScripts, recentTts, recentRenders, recentClips] = await Promise.all([
    db
      .select({
        id: scripts.id,
        prompt: scripts.prompt,
        status: scripts.status,
        errorMessage: scripts.errorMessage,
        createdAt: scripts.createdAt,
        updatedAt: scripts.updatedAt,
      })
      .from(scripts)
      .where(eq(scripts.tenantId, tenant.id))
      .orderBy(desc(scripts.createdAt))
      .limit(limit),

    db
      .select({
        id: ttsJobs.id,
        scriptId: ttsJobs.scriptId,
        status: ttsJobs.status,
        createdAt: ttsJobs.createdAt,
        completedAt: ttsJobs.completedAt,
      })
      .from(ttsJobs)
      .where(eq(ttsJobs.tenantId, tenant.id))
      .orderBy(desc(ttsJobs.createdAt))
      .limit(limit),

    db
      .select({
        id: renderJobs.id,
        scriptId: renderJobs.scriptId,
        status: renderJobs.status,
        progress: renderJobs.progress,
        retryCount: renderJobs.retryCount,
        publicUrl: renderJobs.publicUrl,
        errorMessage: renderJobs.errorMessage,
        createdAt: renderJobs.createdAt,
        completedAt: renderJobs.completedAt,
      })
      .from(renderJobs)
      .where(eq(renderJobs.tenantId, tenant.id))
      .orderBy(desc(renderJobs.createdAt))
      .limit(limit),

    db
      .select({
        id: clipPlans.id,
        scriptId: clipPlans.scriptId,
        status: clipPlans.status,
        errorMessage: clipPlans.errorMessage,
        createdAt: clipPlans.createdAt,
        updatedAt: clipPlans.updatedAt,
      })
      .from(clipPlans)
      .where(eq(clipPlans.tenantId, tenant.id))
      .orderBy(desc(clipPlans.createdAt))
      .limit(limit),
  ]);

  // Count active (running/queued/pending/synthesizing/assembling) across all types
  const isActive = (s: string) =>
    ['queued', 'running', 'pending', 'synthesizing', 'assembling', 'generating'].includes(s);

  const activeCount =
    recentScripts.filter((r) => isActive(r.status ?? '')).length +
    recentTts.filter((r) => isActive(r.status ?? '')).length +
    recentRenders.filter((r) => isActive(r.status ?? '')).length +
    recentClips.filter((r) => isActive(r.status ?? '')).length;

  return c.json({
    scripts: recentScripts,
    ttsJobs: recentTts,
    renderJobs: recentRenders,
    clipPlans: recentClips,
    activeCount,
    timestamp: Date.now(),
  });
});
