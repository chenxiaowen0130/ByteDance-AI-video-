/**
 * Integration tests for POST /api/scripts/generate and
 * POST /api/scripts/:id/iterate-from-feedback
 *
 * Uses Hono's built-in request() helper to avoid spinning up a real HTTP
 * server. DB and queue calls are mocked via vi.mock().
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Hono } from 'hono';

// ── Mock all heavy dependencies ───────────────────────────────

vi.mock('db', () => ({
  db: {
    insert:  () => ({ values: () => Promise.resolve() }),
    select:  () => ({ from: () => ({ where: () => Promise.resolve([]) }) }),
    update:  () => ({ set: () => ({ where: () => Promise.resolve() }) }),
  },
  scripts:        {},
  projects:       {},
  scriptVersions: {},
}));

vi.mock('queue', () => ({
  enqueueScriptGeneration: vi.fn().mockResolvedValue(undefined),
  getQueueAdapter: vi.fn(),
}));

vi.mock('agent-core', () => ({
  createLLMClient: vi.fn(() => ({
    complete: vi.fn().mockResolvedValue({ content: '{}', usage: { totalTokens: 10 } }),
  })),
}));

vi.mock('../lib/metrics', () => ({
  inc:            vi.fn(),
  observeLatency: vi.fn(),
  snapshot:       vi.fn(() => ({ uptimeMs: 0, startedAt: 0 })),
}));

vi.mock('../lib/env-config', () => ({
  envConfig: {
    llmProvider: 'mock',
    llmModelName: 'mock-model',
    llmBaseUrl: '',
    llmMaxTokens: 4096,
    volcApiKey: '',
    openaiApiKey: '',
    nodeEnv: 'test',
    uploadDir: '/tmp',
    outputDir: '/tmp',
    dataDir: '/tmp',
    embeddingApiKey: '',
    embeddingBaseUrl: '',
    embeddingModel: 'mock',
    rateLimitGlobalRpm: 100,
    rateLimitLlmRpm: 10,
    queueAdapter: 'memory',
    redisUrl: '',
    authRequired: false,
    jwtSecret: 'test-secret',
    stripeSecretKey: '',
    stripeWebhookSecret: '',
    stripePricePro: '',
    stripePriceEnterprise: '',
    frontendOrigin: '',
    port: 3001,
    volcAccessKeyId: '',
    volcSecretAccessKey: '',
  },
}));

vi.mock('../lib/trace', () => ({
  writeTrace: vi.fn().mockResolvedValue(undefined),
}));

// ── Import route under test ───────────────────────────────────

import { scriptsRoute } from '../routes/scripts-route';

const app = new Hono();
app.route('/api/scripts', scriptsRoute);

// ── Helper ────────────────────────────────────────────────────
async function post(path: string, body: unknown) {
  return app.request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

// ── Tests ─────────────────────────────────────────────────────

describe('POST /api/scripts/generate', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('returns 400 when projectId is missing', async () => {
    const res = await post('/api/scripts/generate', { prompt: 'test prompt' });
    expect(res.status).toBe(400);
    // Zod validator returns Problem Detail (RFC 7807) shape
    const body = await res.json() as { title: string; status: number; errors?: Record<string, string[]> };
    expect(body.title).toBe('Validation failed');
    expect(body.errors?.projectId).toBeDefined();
  });

  it('returns 400 when prompt is missing', async () => {
    const res = await post('/api/scripts/generate', { projectId: '00000000-0000-0000-0000-000000000001' });
    expect(res.status).toBe(400);
    // Zod validator returns Problem Detail (RFC 7807) shape
    const body = await res.json() as { title: string; status: number; errors?: Record<string, string[]> };
    expect(body.title).toBe('Validation failed');
    expect(body.errors?.prompt).toBeDefined();
  });

  it('returns 401 when no tenant context is set', async () => {
    // Valid UUID + prompt passes Zod validation, but without tenant middleware the route returns 401
    const res = await post('/api/scripts/generate', {
      projectId: '00000000-0000-0000-0000-000000000001',
      prompt: 'test prompt for product showcase',
    });
    expect(res.status).toBe(401);
  });
});

describe('POST /api/scripts/:id/iterate-from-feedback', () => {
  it('returns 400 when feedbackItems is empty array', async () => {
    const res = await post('/api/scripts/script-1/iterate-from-feedback', {
      feedbackItems: [],
    });
    expect(res.status).toBe(400);
    const body = await res.json() as { error: string };
    expect(body.error).toMatch(/feedbackItems/i);
  });

  it('returns 400 when feedbackItems contains only blank strings', async () => {
    const res = await post('/api/scripts/script-1/iterate-from-feedback', {
      feedbackItems: ['   ', ''],
    });
    expect(res.status).toBe(400);
  });
});
