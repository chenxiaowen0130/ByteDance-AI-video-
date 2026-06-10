import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { db } from 'db';
import { renderJobs, projects } from 'db';
import { and, eq, desc, count } from 'drizzle-orm';
import { getTenant } from '../lib/tenant-context';
import { getCorrelationId } from '../lib/correlation-id';
import { randomUUID } from 'crypto';
import type { SceneComposition } from 'shared';
import path from 'path';
import fs from 'fs';
import * as metrics from '../lib/metrics';
import { enqueueRenderExecution } from 'queue';
import { publishProgress, subscribeProgress } from '../lib/progress-channel';

export { emitProgress };

const OUTPUT_DIR = process.env.OUTPUT_DIR ?? path.join(process.cwd(), 'output', 'renders');
if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR, { recursive: true });

/**
 * Emit render progress — delegates to the progress channel which is
 * Redis-backed in production (BullMQ) or in-memory in dev.
 * Kept synchronous so it can be used as a ProgressEmitter callback.
 */
function emitProgress(jobId: string, data: object) {
  publishProgress(jobId, data);
}

export const renderRoute = new Hono();

// GET /api/render  — list recent render jobs (tenant-scoped)
renderRoute.get('/', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);
  const limit  = Math.min(parseInt(c.req.query('limit')  ?? '20', 10), 100);
  const offset = Math.max(parseInt(c.req.query('offset') ?? '0',  10), 0);
  const [{ total }] = await db.select({ total: count() }).from(renderJobs)
    .where(eq(renderJobs.tenantId, tenant.id));
  const rows = await db
    .select()
    .from(renderJobs)
    .where(eq(renderJobs.tenantId, tenant.id))
    .orderBy(desc(renderJobs.createdAt))
    .limit(limit)
    .offset(offset);
  return c.json({ jobs: rows, total, limit, offset });
});

// POST /api/render  — enqueue a render job
renderRoute.post('/', async (c) => {
  const body = await c.req.json<{
    projectId: string;
    composition: SceneComposition;
    outputFormat?: string;
    outputResolution?: string;
    scriptId?: string;
  }>();

  if (!body.projectId) return c.json({ error: 'projectId is required' }, 400);
  if (!body.composition) return c.json({ error: 'composition is required' }, 400);

  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);

  // Verify project belongs to the tenant
  const [project] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.id, body.projectId), eq(projects.tenantId, tenant.id)))
    .limit(1);
  if (!project) return c.json({ error: 'Project not found' }, 404);

  const id = randomUUID();
  const now = Date.now();

  await db.insert(renderJobs).values({
    id,
    tenantId: tenant.id,
    projectId: body.projectId,
    scriptId: body.scriptId ?? null,
    compositionJson: JSON.stringify(body.composition),
    outputFormat: body.outputFormat ?? 'mp4',
    outputResolution: body.outputResolution ?? '1920x1080',
    status: 'queued',
    progress: 0,
    currentFrame: 0,
    totalFrames: 0,
    retryCount: 0,
    createdAt: now,
  });

  // Enqueue render job (worker runs Remotion; InMemoryAdapter runs it in-process via server/index.ts handler)
  await enqueueRenderExecution({
    jobId: id,
    correlationId: getCorrelationId(c),
    projectId: body.projectId,
    scriptId: body.scriptId ?? '',
    compositionJson: JSON.stringify(body.composition),
    outputFormat: body.outputFormat ?? 'mp4',
    outputResolution: body.outputResolution ?? '1920x1080',
  });
  metrics.inc('render_jobs_queued');
  return c.json({ id, status: 'queued' }, 202);
});

// POST /api/render/partial — enqueue a partial render job for a scene/frame range
renderRoute.post('/partial', async (c) => {
  const body = await c.req.json<{
    projectId: string;
    composition: SceneComposition;
    outputFormat?: string;
    outputResolution?: string;
    scriptId?: string;
    sceneIndex?: number;
    frameRange?: { startFrame: number; endFrame: number };
  }>();

  if (!body.projectId) return c.json({ error: 'projectId is required' }, 400);
  if (!body.composition) return c.json({ error: 'composition is required' }, 400);

  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);

  // Verify project belongs to the tenant
  const [project] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.id, body.projectId), eq(projects.tenantId, tenant.id)))
    .limit(1);
  if (!project) return c.json({ error: 'Project not found' }, 404);

  const id = randomUUID();
  const now = Date.now();

  await db.insert(renderJobs).values({
    id,
    tenantId: tenant.id,
    projectId: body.projectId,
    scriptId: body.scriptId ?? null,
    compositionJson: JSON.stringify(body.composition),
    outputFormat: body.outputFormat ?? 'mp4',
    outputResolution: body.outputResolution ?? '1920x1080',
    status: 'queued',
    progress: 0,
    currentFrame: 0,
    totalFrames: 0,
    retryCount: 0,
    createdAt: now,
  });

  await enqueueRenderExecution({
    jobId: id,
    correlationId: getCorrelationId(c),
    projectId: body.projectId,
    scriptId: body.scriptId ?? '',
    compositionJson: JSON.stringify(body.composition),
    outputFormat: body.outputFormat ?? 'mp4',
    outputResolution: body.outputResolution ?? '1920x1080',
  });
  metrics.inc('partial_render_jobs_queued');

  return c.json(
    {
      id,
      status: 'queued',
      mode: 'partial',
      sceneIndex: body.sceneIndex ?? null,
      frameRange: body.frameRange ?? null,
    },
    202,
  );
});

// GET /api/render/:jobId — poll job status
renderRoute.get('/:jobId', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);
  const jobId = c.req.param('jobId');
  const [job] = await db.select().from(renderJobs)
    .where(and(eq(renderJobs.id, jobId), eq(renderJobs.tenantId, tenant.id)));
  if (!job) return c.json({ error: 'Job not found' }, 404);
  return c.json(job);
});

// GET /api/render/:jobId/stream — SSE progress stream with DB polling fallback
renderRoute.get('/:jobId/stream', async (c) => {
  const jobId = c.req.param('jobId');

  return streamSSE(c, async (stream) => {
    // Send initial state
    const [job] = await db.select().from(renderJobs).where(eq(renderJobs.id, jobId));
    if (!job) {
      await stream.writeSSE({ data: JSON.stringify({ error: 'Job not found' }), event: 'error' });
      return;
    }

    if (job.status === 'completed' || job.status === 'failed') {
      await stream.writeSSE({ data: JSON.stringify(job), event: 'status' });
      return;
    }

    // Subscribe to live updates via progress channel (in-memory dev, Redis prod)
    await new Promise<void>((resolve) => {
      let pollTimer: ReturnType<typeof setInterval> | null = null;
      let unsubscribeFn: (() => void | Promise<void>) | null = null;

      const cleanup = async () => {
        if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
        if (unsubscribeFn) { await unsubscribeFn(); unsubscribeFn = null; }
      };

      const rawListener = async (rawData: string) => {
        await stream.write(rawData);
        try {
          const parsed = JSON.parse(rawData.replace(/^data: /, '').trim()) as { status?: string };
          if (parsed.status === 'completed' || parsed.status === 'failed') {
            await cleanup();
            resolve();
          }
        } catch { /* ignore malformed messages */ }
      };

      // Wire up subscription asynchronously then start DB polling fallback
      subscribeProgress(jobId, rawListener).then((unsub) => {
        unsubscribeFn = unsub;

        // DB polling fallback — catches updates from a separate worker process
        // and covers the window before the subscription is fully established
        pollTimer = setInterval(async () => {
          try {
            const [current] = await db.select().from(renderJobs).where(eq(renderJobs.id, jobId));
            if (!current) return;
            if (current.status === 'running') {
              await stream.writeSSE({ data: JSON.stringify({ status: 'running', progress: current.progress }), event: 'status' });
            } else if (current.status === 'completed' || current.status === 'failed') {
              await stream.writeSSE({ data: JSON.stringify(current), event: 'status' });
              await cleanup();
              resolve();
            }
          } catch { /* ignore transient DB errors in polling */ }
        }, 2_000);
      }).catch(() => {
        // If channel subscription fails, rely entirely on DB polling
        pollTimer = setInterval(async () => {
          try {
            const [current] = await db.select().from(renderJobs).where(eq(renderJobs.id, jobId));
            if (!current) return;
            if (current.status === 'completed' || current.status === 'failed') {
              await stream.writeSSE({ data: JSON.stringify(current), event: 'status' });
              cleanup().finally(() => resolve());
            }
          } catch { /* ignore */ }
        }, 2_000);
      });

      // Cleanup on client disconnect
      stream.onAbort(() => { cleanup().finally(() => resolve()); });
    });
  });
});

// POST /api/render/:jobId/retry  — re-run a failed or stuck render job
renderRoute.post('/:jobId/retry', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);
  const jobId = c.req.param('jobId');

  const [job] = await db.select().from(renderJobs)
    .where(and(eq(renderJobs.id, jobId), eq(renderJobs.tenantId, tenant.id)));
  if (!job) return c.json({ error: 'Render job not found' }, 404);

  if (job.status === 'running') {
    return c.json({ error: 'Job is already running' }, 409);
  }

  // Verify composition is parseable before re-enqueuing
  try {
    JSON.parse(job.compositionJson);
  } catch {
    return c.json({ error: 'Stored composition is corrupt; start a new render instead' }, 422);
  }

  await db
    .update(renderJobs)
    .set({
      status: 'queued',
      progress: 0,
      currentFrame: 0,
      errorMessage: null,
      outputPath: null,
      publicUrl: null,
      startedAt: null,
      completedAt: null,
      retryCount: (job.retryCount ?? 0) + 1,
    })
    .where(eq(renderJobs.id, jobId));

  // Re-enqueue so the worker picks it up (works for both InMemory and BullMQ adapters)
  await enqueueRenderExecution({
    jobId,
    correlationId: getCorrelationId(c),
    projectId: job.projectId,
    scriptId: job.scriptId ?? '',
    compositionJson: job.compositionJson,
    outputFormat: job.outputFormat ?? 'mp4',
    outputResolution: job.outputResolution ?? '1920x1080',
  });
  metrics.inc('render_jobs_retried');
  return c.json({ id: jobId, status: 'queued', retryCount: (job.retryCount ?? 0) + 1 }, 202);
});
