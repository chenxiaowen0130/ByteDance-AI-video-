import { Hono } from 'hono';
import { db, jobTraces } from 'db';
import { eq, desc } from 'drizzle-orm';
import { authMiddleware } from '../middleware/auth-middleware';

export const traceRoute = new Hono();

// All trace endpoints are admin-only (operational data)
traceRoute.use('*', authMiddleware);
traceRoute.use('*', async (c, next) => {
  const auth = c.get('auth');
  if (auth?.role !== 'admin') return c.json({ error: 'Forbidden' }, 403);
  await next();
});

// ── GET /api/traces?jobId= ────────────────────────────────────
// Fetch all trace steps for a given job.
traceRoute.get('/', async (c) => {
  const jobId = c.req.query('jobId');
  if (!jobId) return c.json({ error: 'jobId query param is required' }, 400);

  const rows = await db
    .select()
    .from(jobTraces)
    .where(eq(jobTraces.jobId, jobId))
    .orderBy(jobTraces.createdAt);

  return c.json({ traces: rows });
});

// ── GET /api/traces/recent ────────────────────────────────────
// Fetch the 50 most recent trace entries across all jobs.
traceRoute.get('/recent', async (c) => {
  const rows = await db
    .select()
    .from(jobTraces)
    .orderBy(desc(jobTraces.createdAt))
    .limit(50);

  return c.json({ traces: rows });
});

// ── GET /api/traces/search-summary?hours=24&topN=5 ───────────
// Aggregated view for asset search observability.
traceRoute.get('/search-summary', async (c) => {
  const hours = Math.max(1, Math.min(parseInt(c.req.query('hours') ?? '24', 10), 24 * 14));
  const topN = Math.max(1, Math.min(parseInt(c.req.query('topN') ?? '5', 10), 30));
  const sinceMs = Date.now() - hours * 60 * 60 * 1000;

  const rows = await db
    .select()
    .from(jobTraces)
    .orderBy(desc(jobTraces.createdAt))
    .limit(1000);

  const searchTraces = rows.filter((row) => row.step === 'asset_search' && row.createdAt >= sinceMs);
  const completed = searchTraces.filter((row) => row.status === 'completed');
  const failed = searchTraces.filter((row) => row.status === 'failed');

  const queryStats = new Map<string, { count: number; totalReturned: number }>();
  const modeStats: Record<'keyword' | 'hybrid', number> = { keyword: 0, hybrid: 0 };
  const failureStats = new Map<string, number>();

  for (const row of completed) {
    let query = '';
    let mode: 'keyword' | 'hybrid' = 'keyword';
    let returnedCount = 0;

    try {
      const input = row.inputJson ? JSON.parse(row.inputJson) as { query?: string; mode?: string } : {};
      const output = row.outputJson ? JSON.parse(row.outputJson) as { returnedCount?: number } : {};
      query = (input.query ?? '').trim();
      mode = input.mode === 'hybrid' ? 'hybrid' : 'keyword';
      returnedCount = Number.isFinite(output.returnedCount) ? (output.returnedCount as number) : 0;
    } catch {
      // Ignore malformed trace payloads.
    }

    if (!query) continue;

    modeStats[mode] += 1;
    const existing = queryStats.get(query) ?? { count: 0, totalReturned: 0 };
    existing.count += 1;
    existing.totalReturned += returnedCount;
    queryStats.set(query, existing);
  }

  for (const row of failed) {
    const reason = (row.errorMessage ?? 'unknown').slice(0, 120);
    failureStats.set(reason, (failureStats.get(reason) ?? 0) + 1);
  }

  const topQueries = Array.from(queryStats.entries())
    .map(([query, stats]) => ({
      query,
      count: stats.count,
      avgReturned: stats.count > 0 ? stats.totalReturned / stats.count : 0,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, topN);

  const failureReasons = Array.from(failureStats.entries())
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, topN);

  return c.json({
    windowHours: hours,
    totalSearchCompleted: completed.length,
    totalSearchFailed: failed.length,
    modeBreakdown: modeStats,
    topQueries,
    failureReasons,
  });
});
