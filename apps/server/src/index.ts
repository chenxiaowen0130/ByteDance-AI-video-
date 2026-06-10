import { Hono } from 'hono';
import { serve, upgradeWebSocket } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { correlationIdMiddleware } from './lib/correlation-id';
import { projectsRoute } from './routes/projects-route';
import { assetsRoute } from './routes/assets-route';
import { scriptsRoute } from './routes/scripts-route';
import { renderRoute, emitProgress } from './routes/render-route-v2';
import { generationRoute } from './routes/generation-route';
import { traceRoute } from './routes/trace-route';
import { viralRoute } from './routes/viral-route';
import { attributionRoute } from './routes/attribution-route';
import { coldStartRoute } from './routes/cold-start-route';
import { complianceRoute } from './routes/compliance-route';
import { ttsRoute } from './routes/tts-route';
import { bgmRoute } from './routes/bgm-route';
import { clipRoute } from './routes/clip-route';
import { tasksRoute } from './routes/tasks-route';
import { authRoute } from './routes/auth-route';
import { billingRoute } from './routes/billing-route';
import { feedbackRoute } from './routes/feedback-route';
import { adminRoute } from './routes/admin-route';
import { templatesRoute } from './routes/templates-route';
import { teamRoute } from './routes/team-route';
import { createCollabRoute } from './routes/collab-route';
import { initDb, db, seedPlans } from 'db';
import { attributionEvents } from 'db';
import { projects } from 'db';
import { sql, gte } from 'drizzle-orm';
import { bulkLoad as bulkLoadWinningPatterns } from 'analytics';
import type { PerformanceEvent } from 'analytics';
import { randomUUID } from 'crypto';
import * as metrics from './lib/metrics';
import { envConfig } from './lib/env-config';
import { globalRateLimit, llmRateLimit, authRateLimit } from './middleware/rate-limit-middleware';
import { authMiddleware } from './middleware/auth-middleware';
import { tenantMiddleware } from './middleware/tenant-middleware';
import { withQuotaEnforcement, withUsageTracking } from './middleware/usage-middleware';
import { getMetricsText } from './lib/prometheus-metrics';
import { openApiSpec } from './lib/openapi';
import { installGracefulShutdown } from './lib/graceful-shutdown';
import { warmupVectorStore } from './lib/vector-store';
import { getQueueAdapter, setQueueAdapter, Queues, BullMQAdapter } from 'queue';
import {
  handleScriptGeneration,
  handleTtsSynthesis,
  handleComplianceCheck,
  handleRenderExecution,
  handleAssetEmbedding,
} from './lib/queue-handlers';

const app = new Hono();

// ── Middleware ───────────────────────────────────────────────
// Correlation ID — must be first so all downstream handlers can access it
app.use('*', correlationIdMiddleware());

// CORS: dynamic origin function — safe default rejects all cross-origin in production
const allowedOrigins = envConfig.frontendOrigin
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const corsOrigin = (origin: string | undefined): string | null => {
  if (envConfig.nodeEnv !== 'production') return origin ?? '*';
  if (!origin || allowedOrigins.length === 0) return null;
  if (allowedOrigins.includes(origin)) return origin;
  return null;
};
app.use('*', cors({ origin: corsOrigin, allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'] }));
app.use('*', logger());

// Rate limiting — global for all /api/*
app.use('/api/*', globalRateLimit);

// Body size limit (default 100MB for JSON, 500MB for multipart)
const MAX_JSON_BODY_BYTES = 100 * 1024 * 1024;
app.use('*', async (c, next) => {
  const rawLen = parseInt(c.req.header('content-length') ?? '0', 10);
  const contentLength = isNaN(rawLen) ? 0 : rawLen;
  const contentType = c.req.header('content-type') ?? '';
  const isMultipart = contentType.includes('multipart/form-data');
  const maxSize = isMultipart ? 500 * 1024 * 1024 : MAX_JSON_BODY_BYTES;
  if (contentLength > maxSize) {
    return c.json({ error: `Request body too large. Max ${maxSize / (1024 * 1024)}MB` }, 413);
  }
  await next();
});

// Attach a request ID and count every request
app.use('*', async (c, next) => {
  const reqId = (c.req.header('x-request-id') as string | undefined) ?? randomUUID();
  c.res.headers.set('x-request-id', reqId);
  metrics.inc('requests_total');
  await next();
});

// ── Routes ───────────────────────────────────────────────────
// Auth endpoints (no auth required for login/register/refresh)
// Strict rate limit on login/register to prevent brute-force and credential-stuffing.
app.use('/api/auth/login', authRateLimit);
app.use('/api/auth/register', authRateLimit);
app.route('/api/auth', authRoute);

// Auth middleware for all other /api/* routes (bypass in dev without AUTH_REQUIRED)
app.use('/api/*', authMiddleware);
// Tenant middleware — establishes tenant context for all authenticated requests
app.use('/api/*', tenantMiddleware);

// LLM-intensive endpoints get stricter rate limiting
app.use('/api/projects', withQuotaEnforcement('project_created'));
app.use('/api/generate/*', withUsageTracking('video_generated'));

app.route('/api/projects', projectsRoute);
app.route('/api/assets', assetsRoute);
// Quota enforcement & usage tracking for billable operations
app.use('/api/scripts/generate', withQuotaEnforcement('script_generated'));
app.use('/api/scripts/generate', withUsageTracking('script_generated'));
app.use('/api/render/*', withQuotaEnforcement('video_generated'));
app.use('/api/render/*', withUsageTracking('video_generated'));

app.use('/api/scripts/*', llmRateLimit);
app.route('/api/scripts', scriptsRoute);
app.route('/api/render', renderRoute);
app.route('/api/generate', generationRoute);
app.route('/api/traces', traceRoute);
app.use('/api/viral/*', llmRateLimit);
app.route('/api/viral', viralRoute);
app.route('/api/attribution', attributionRoute);
app.use('/api/cold-start/*', llmRateLimit);
app.route('/api/cold-start', coldStartRoute);
app.use('/api/compliance/*', llmRateLimit);
app.route('/api/compliance', complianceRoute);
app.route('/api/tts', ttsRoute);
app.route('/api/bgm', bgmRoute);
app.use('/api/clip/*', llmRateLimit);
app.route('/api/clip', clipRoute);
app.route('/api/tasks', tasksRoute);
app.route('/api/billing', billingRoute);
app.route('/api/feedback', feedbackRoute);
app.route('/api/admin', adminRoute);
app.route('/api/templates', templatesRoute);
app.route('/api/team', teamRoute);
app.route('/api/collab', createCollabRoute(upgradeWebSocket));

// ── Health check ─────────────────────────────────────────────
app.get('/api/health', (c) =>
  c.json({ ok: true, ts: Date.now(), uptime: process.uptime() }),
);
app.get('/api/health/ready', async (c) => {
  const checks: Record<string, 'up' | 'down'> = {};
  let allUp = true;

  try {
    await db.select({ one: sql`1` }).from(projects).limit(1);
    checks.db = 'up';
  } catch {
    checks.db = 'down';
    allUp = false;
  }

  checks.volcengine = envConfig.volcApiKey ? 'up' : 'down';
  if (!envConfig.volcApiKey && envConfig.llmProvider !== 'mock') {
    allUp = false;
  }

  return c.json({ ready: allUp, checks }, allUp ? 200 : 503);
});

// ── Metrics guard helper ─────────────────────────────────────
function isMetricsAuthorized(c: import('hono').Context): boolean {
  const secret = envConfig.metricsSecret;
  if (secret) {
    const provided = c.req.header('x-metrics-secret') ?? c.req.query('secret');
    return provided === secret;
  }
  // In production without a configured secret, block requests that came through a proxy
  if (envConfig.nodeEnv === 'production') {
    const forwarded = c.req.header('x-forwarded-for') ?? c.req.header('cf-connecting-ip');
    return !forwarded; // only allow direct loopback connections
  }
  return true;
}

app.get('/api/health/metrics', (c) => {
  if (!isMetricsAuthorized(c)) return c.json({ error: 'Unauthorized' }, 401);
  return c.json(metrics.snapshot());
});

// ── Prometheus metrics endpoint ──────────────────────────────
app.get('/metrics', async (c) => {
  if (!isMetricsAuthorized(c)) return c.text('Unauthorized', 401);
  const text = await getMetricsText();
  c.header('Content-Type', 'text/plain; version=0.0.4');
  return c.text(text);
});

// ── API documentation ───────────────────────────────────────
app.get('/api/docs/openapi.json', (c) => c.json(openApiSpec));
app.get('/api/docs', (c) => {
  const html = `<!DOCTYPE html>
<html><head><title>AIGC API Docs</title>
<meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<script id="api-reference" data-url="/api/docs/openapi.json"></script>
<script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script>
</head><body></body></html>`;
  c.header('Content-Type', 'text/html; charset=utf-8');
  return c.text(html);
});

// ── Static file serving for renders and audio ────────────────
app.use('/output/*', serveStatic({ root: '.' }));

const PORT = parseInt(process.env.PORT ?? '3001', 10);

// Initialize DB then start server
initDb().then(async () => {
  await seedPlans();

  // ── Analytics warmup: load recent attribution events into in-memory store ──
  try {
    const windowMs = 30 * 24 * 60 * 60 * 1000; // 30 days
    const since = Date.now() - windowMs;
    const rows = await db
      .select()
      .from(attributionEvents)
      .where(gte(attributionEvents.createdAt, since))
      .limit(5000);

    const events: PerformanceEvent[] = rows.map((r) => {
      let factors: Record<string, string | number> = {};
      try { factors = JSON.parse(r.factors) as Record<string, string | number>; } catch { /* ignore */ }
      return {
        eventType: 'ctr',
        scriptId:  '',
        category:  typeof factors.category === 'string' ? factors.category : 'generic',
        hookType:  typeof factors.hookType  === 'string' ? factors.hookType  : undefined,
        style:     typeof factors.style     === 'string' ? factors.style     : undefined,
        tone:      typeof factors.tone      === 'string' ? factors.tone      : undefined,
        value:     1,
        timestamp: r.createdAt,
      };
    });
    bulkLoadWinningPatterns(events);
    console.log(`[Server] Analytics warmup: loaded ${events.length} events`);
  } catch (err) {
    console.warn('[Server] Analytics warmup failed (non-fatal):', err instanceof Error ? err.message : err);
  }

  // ── Vector store warmup: load existing embeddings from assets table ──
  try {
    await warmupVectorStore(db);
  } catch (err) {
    console.warn('[Server] Vector store warmup failed (non-fatal):', err instanceof Error ? err.message : err);
  }

  // ── Queue Adapter Setup ───────────────────────────────────
  // Use BullMQ when QUEUE_ADAPTER=bullmq (production), otherwise InMemory (dev)
  const useBullMQ = envConfig.queueAdapter === 'bullmq';
  const queueAdapter = useBullMQ
    ? new BullMQAdapter(envConfig.redisUrl)
    : getQueueAdapter();
  if (useBullMQ) {
    setQueueAdapter(queueAdapter);
    console.log(`[Server] Queue: BullMQ (Redis: ${envConfig.redisUrl})`);
  } else {
    console.log('[Server] Queue: InMemory (dev)');
  }

  // Register in-process handlers (for InMemoryAdapter dev mode, or when QUEUE_ADAPTER=memory)
  // In production with BullMQ these registrations are no-ops — the worker process handles them.
  if (!useBullMQ) {
    queueAdapter.register(Queues.SCRIPT_GENERATION, (d: unknown) => handleScriptGeneration(d as Parameters<typeof handleScriptGeneration>[0]));
    queueAdapter.register(Queues.RENDER_EXECUTION, (d: unknown) => handleRenderExecution(d as Parameters<typeof handleRenderExecution>[0], emitProgress));
    queueAdapter.register(Queues.COMPLIANCE_CHECK, (d: unknown) => handleComplianceCheck(d as Parameters<typeof handleComplianceCheck>[0]));
    queueAdapter.register(Queues.TTS_SYNTHESIS, (d: unknown) => handleTtsSynthesis(d as Parameters<typeof handleTtsSynthesis>[0]));
    queueAdapter.register(Queues.ASSET_EMBEDDING, (d: unknown) => handleAssetEmbedding(d as Parameters<typeof handleAssetEmbedding>[0]));
  }
  const server = serve({ fetch: app.fetch, port: PORT }, (info) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- lazy-load to avoid import ordering issues in startup
    const log = require('./lib/logger').logger;
    log.info({ port: info.port }, 'AIGC Server started');
    log.info({ endpoints: [
      'GET  /api/health',
      'GET  /api/health/ready',
      'GET  /metrics',
      'GET  /api/docs',
      'GET  /api/auth/config',
      'POST /api/auth/login',
      'POST /api/auth/register',
      'POST /api/auth/onboarding',
      'POST /api/projects',
      'POST /api/scripts/generate',
      'POST /api/render',
      'POST /api/generate/scenes',
      'POST /api/billing/create-checkout',
      'POST /api/feedback/rate',
      'GET  /api/admin/dashboard',
    ]}, 'Available endpoints');
  });

  installGracefulShutdown(server as import('http').Server, {
    closeQueue: () => queueAdapter.shutdown(),
  });
}).catch((err) => {
  console.error('[Server] DB init failed:', err);
  process.exit(1);
});

export { app };


