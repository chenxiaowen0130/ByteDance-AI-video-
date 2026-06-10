import { Hono } from 'hono';
import { db, ttsJobs, scripts } from 'db';
import { and, eq, desc } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import * as metrics from '../lib/metrics';
import { enqueueTtsSynthesis } from 'queue';
import { getTenant } from '../lib/tenant-context';

export const ttsRoute = new Hono();

// ── Helpers ───────────────────────────────────────────────────

interface SceneSource {
  index: number;
  text: string;
  durationInFrames: number;
}

function extractScenes(scriptRow: typeof scripts.$inferSelect): SceneSource[] {
  // Prefer storyboard scenes (have durationInFrames), fall back to script scenes
  if (scriptRow.storyboardJson) {
    try {
      const sb = JSON.parse(scriptRow.storyboardJson) as {
        scenes?: Array<{
          index: number;
          title: string;
          description: string;
          durationInFrames: number;
          narration?: string;
          promptText?: string;
        }>;
      };
      if (Array.isArray(sb.scenes) && sb.scenes.length > 0) {
        return sb.scenes.map((s) => ({
          index: s.index,
          text: s.narration ?? s.promptText ?? s.description ?? s.title ?? '',
          durationInFrames: s.durationInFrames ?? 90,
        }));
      }
    } catch { /* fall through */ }
  }
  if (scriptRow.scriptJson) {
    try {
      const sc = JSON.parse(scriptRow.scriptJson) as {
        scenes?: Array<{ index: number; description: string; estimatedDurationFrames?: number; keyVisual?: string }>;
        hook?: string;
        body?: string;
        callToAction?: string;
      };
      if (Array.isArray(sc.scenes) && sc.scenes.length > 0) {
        return sc.scenes.map((s) => ({
          index: s.index,
          text: s.description,
          durationInFrames: s.estimatedDurationFrames ?? 90,
        }));
      }
      // Flat script fallback
      const fullText = [sc.hook, sc.body, sc.callToAction].filter(Boolean).join(' ');
      if (fullText) return [{ index: 0, text: fullText, durationInFrames: 450 }];
    } catch { /* fall through */ }
  }
  return [];
}

// ── POST /api/tts/synthesize ──────────────────────────────────

ttsRoute.post('/synthesize', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== 'object') return c.json({ error: 'Invalid body' }, 400);

  const { scriptId, voiceType = 'zh_female_shuangkuaisisi', speedRatio = 1.0 } = body as {
    scriptId?: string;
    voiceType?: string;
    speedRatio?: number;
  };

  if (!scriptId || typeof scriptId !== 'string') return c.json({ error: 'scriptId required' }, 400);

  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);

  // Validate voiceType allowlist to prevent path traversal
  const ALLOWED_VOICE_TYPES = [
    'zh_female_shuangkuaisisi', 'zh_male_xiaoming',
    'zh_female_xiaomei',        'zh_male_jingqiang',
    'en_female_sarah',          'en_male_adam',
    'en_female_emily',          'en_male_ryan',
    'ja_female_yuki',           'ja_male_kenji',
    'ko_female_yuna',           'ko_male_junho',
  ];
  const safeVoiceType = ALLOWED_VOICE_TYPES.includes(voiceType) ? voiceType : 'zh_female_shuangkuaisisi';
  const safeSpeed = Math.max(0.5, Math.min(2.0, Number(speedRatio) || 1.0));

  // Load script (tenant-scoped)
  const [scriptRow] = await db.select().from(scripts)
    .where(and(eq(scripts.id, scriptId), eq(scripts.tenantId, tenant.id)));
  if (!scriptRow) return c.json({ error: 'Script not found' }, 404);

  const scenes = extractScenes(scriptRow);
  if (scenes.length === 0) return c.json({ error: 'No scenes with text found in script' }, 422);

  // Create job record
  const jobId = randomUUID();
  await db.insert(ttsJobs).values({
    id: jobId,
    tenantId: tenant.id,
    scriptId,
    voiceType: safeVoiceType,
    speedRatio: safeSpeed,
    scenesJson: '[]',
    srtContent: '',
    status: 'synthesizing',
  });

  // Enqueue synthesis — worker handles it, or InMemoryAdapter runs it in-process
  await enqueueTtsSynthesis({ ttsJobId: jobId, scriptId, voiceType: safeVoiceType, speedRatio: safeSpeed });

  metrics.inc('tts_jobs_created');
  return c.json({ jobId, status: 'synthesizing', sceneCount: scenes.length }, 202);
});

// ── GET /api/tts/job/:jobId ───────────────────────────────────

ttsRoute.get('/job/:jobId', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);
  const { jobId } = c.req.param();
  const [row] = await db.select().from(ttsJobs)
    .where(and(eq(ttsJobs.id, jobId), eq(ttsJobs.tenantId, tenant.id)));
  if (!row) return c.json({ error: 'TTS job not found' }, 404);

  return c.json({
    jobId: row.id,
    scriptId: row.scriptId,
    voiceType: row.voiceType,
    speedRatio: row.speedRatio,
    status: row.status,
    scenes: (() => { try { return JSON.parse(row.scenesJson); } catch { return []; } })(),
    srtContent: row.srtContent,
    createdAt: row.createdAt,
    completedAt: row.completedAt,
  });
});

// ── GET /api/tts/latest/:scriptId ─────────────────────────────

ttsRoute.get('/latest/:scriptId', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);
  const { scriptId } = c.req.param();
  const rows = await db
    .select()
    .from(ttsJobs)
    .where(and(eq(ttsJobs.scriptId, scriptId), eq(ttsJobs.tenantId, tenant.id)))
    .orderBy(desc(ttsJobs.createdAt))
    .limit(1);

  if (rows.length === 0) return c.json({ error: 'No TTS job found for this script' }, 404);

  const row = rows[0]!;
  return c.json({
    jobId: row.id,
    scriptId: row.scriptId,
    voiceType: row.voiceType,
    speedRatio: row.speedRatio,
    status: row.status,
    scenes: (() => { try { return JSON.parse(row.scenesJson); } catch { return []; } })(),
    srtContent: row.srtContent,
    createdAt: row.createdAt,
    completedAt: row.completedAt,
  });
});

// ── GET /api/tts/srt/:jobId ───────────────────────────────────

ttsRoute.get('/srt/:jobId', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);
  const { jobId } = c.req.param();
  const [row] = await db.select().from(ttsJobs)
    .where(and(eq(ttsJobs.id, jobId), eq(ttsJobs.tenantId, tenant.id)));
  if (!row) return c.json({ error: 'TTS job not found' }, 404);

  c.header('Content-Type', 'text/srt; charset=utf-8');
  c.header('Content-Disposition', `attachment; filename="subtitles-${jobId.slice(0, 8)}.srt"`);
  return c.text(row.srtContent);
});

// ── POST /api/tts/retry/:jobId ────────────────────────────────
// Re-synthesize using the stored job parameters (voiceType, speedRatio, scriptId).

ttsRoute.post('/retry/:jobId', async (c) => {
  const { jobId } = c.req.param();

  const [row] = await db.select().from(ttsJobs).where(eq(ttsJobs.id, jobId));
  if (!row) return c.json({ error: 'TTS job not found' }, 404);

  if (row.status === 'synthesizing') {
    return c.json({ error: 'Job is already synthesizing' }, 409);
  }
  if (row.status === 'completed') {
    return c.json({ error: 'Job is already completed. Delete and re-synthesize if you need a new version.' }, 409);
  }

  // Load script
  const [scriptRow] = await db.select().from(scripts).where(eq(scripts.id, row.scriptId));
  if (!scriptRow) return c.json({ error: 'Script not found' }, 404);

  const scenes = extractScenes(scriptRow);
  if (scenes.length === 0) return c.json({ error: 'No scenes found in script' }, 422);

  // Reset job to synthesizing
  await db.update(ttsJobs)
    .set({ status: 'synthesizing', scenesJson: '[]', srtContent: '', completedAt: null })
    .where(eq(ttsJobs.id, jobId));

  const safeVoiceType = row.voiceType;
  const safeSpeed = row.speedRatio ?? 1.0;

  // Re-enqueue synthesis
  await enqueueTtsSynthesis({ ttsJobId: jobId, scriptId: row.scriptId, voiceType: safeVoiceType, speedRatio: safeSpeed });

  metrics.inc('tts_jobs_retried');
  return c.json({ jobId, status: 'synthesizing', sceneCount: scenes.length }, 202);
});
