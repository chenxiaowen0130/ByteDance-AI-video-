import { Hono } from 'hono';
import { db, clipPlans, scripts, assets, generatedAssets, bgmAssignments, ttsJobs } from 'db';
import { eq, and, desc } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import { createLLMClient } from 'agent-core';
import * as metrics from '../lib/metrics';
import { resolveLLMConfig } from '../lib/llm-config';

export const clipRoute = new Hono();

// ── Types ─────────────────────────────────────────────────────

export type TransitionType = 'cut' | 'fade' | 'dissolve' | 'slide' | 'zoom';

export interface ClipEntry {
  sceneIndex: number;
  sceneTitle: string;
  sceneDescription: string;
  /** null = no suitable asset found — caller should trigger generation */
  assetId: string | null;
  assetType: 'image' | 'video' | 'generated' | 'placeholder';
  assetUrl: string;
  matchReason: string;
  matchScore: number;         // 0–1
  durationFrames: number;
  transition: TransitionType;
  transitionDurationFrames: number;
  needsGeneration: boolean;
}

export interface ClipAssemblyPlan {
  scriptId: string;
  totalDurationFrames: number;
  fps: number;
  clips: ClipEntry[];
  summary: string;
  suggestedBgmMood: string;
  assembledAt: number;
}

// ── Helpers ───────────────────────────────────────────────────

function clamp(val: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, val));
}

// ── POST /api/clip/assemble ───────────────────────────────────

clipRoute.post('/assemble', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== 'object')
    return c.json({ error: 'Invalid body' }, 400);

  const { scriptId } = body as { scriptId?: string };
  if (!scriptId || typeof scriptId !== 'string')
    return c.json({ error: 'scriptId required' }, 400);

  // Load script
  const [scriptRow] = await db.select().from(scripts).where(eq(scripts.id, scriptId));
  if (!scriptRow) return c.json({ error: 'Script not found' }, 404);

  // Parse storyboard scenes
  let storyboardScenes: Array<{
    index: number;
    title?: string;
    description: string;
    estimatedDurationFrames?: number;
    keyVisual?: string;
  }> = [];

  try {
    const sb = JSON.parse(scriptRow.storyboardJson ?? '{}') as {
      scenes?: Array<{ index: number; title?: string; description: string; estimatedDurationFrames?: number; keyVisual?: string }>;
    };
    storyboardScenes = sb.scenes ?? [];
  } catch {
    // fallback: use script scenes
    try {
      const sc = JSON.parse(scriptRow.scriptJson ?? '{}') as {
        scenes?: Array<{ index: number; title?: string; description: string; estimatedDurationFrames?: number }>;
      };
      storyboardScenes = sc.scenes ?? [];
    } catch { /* no scenes */ }
  }

  if (storyboardScenes.length === 0) {
    return c.json({ error: 'No storyboard scenes found. Generate a storyboard first.' }, 422);
  }

  // Load project assets
  const projectAssets = await db
    .select()
    .from(assets)
    .where(eq(assets.projectId, scriptRow.projectId));

  // Load generated assets (completed only)
  const genAssets = await db
    .select()
    .from(generatedAssets)
    .where(and(eq(generatedAssets.scriptId, scriptId)));

  const completedGenAssets = genAssets.filter((a) => a.status === 'completed' && a.publicUrl);

  // Build asset catalogue for LLM context
  const assetCatalogue = [
    ...projectAssets.map((a) => {
      let meta: Record<string, unknown> = {};
      try { meta = JSON.parse(a.metadata) as Record<string, unknown>; } catch { /* ignore */ }
      return {
        id: a.id,
        source: 'uploaded' as const,
        type: a.mimeType.startsWith('video/') ? 'video' : 'image',
        fileName: a.fileName,
        tags: (meta['tags'] as string[] | undefined) ?? [],
        description: (meta['description'] as string | undefined) ?? '',
        url: a.publicUrl,
      };
    }),
    ...completedGenAssets.map((a) => ({
      id: a.id,
      source: 'generated' as const,
      type: a.type as 'image' | 'video',
      fileName: `generated-scene-${a.sceneIndex}`,
      tags: [`scene-${a.sceneIndex}`],
      description: a.generationPrompt,
      url: a.publicUrl ?? '',
    })),
  ];

  // Build LLM prompt for scene-to-asset matching
  const scenesText = storyboardScenes
    .map(
      (s) =>
        `Scene ${s.index}: "${s.title ?? 'Untitled'}" — ${s.description}${s.keyVisual ? ` [visual: ${s.keyVisual}]` : ''}`,
    )
    .join('\n');

  const assetsText =
    assetCatalogue.length === 0
      ? '(no assets available — all clips will need generation)'
      : assetCatalogue
          .map(
            (a) =>
              `Asset ${a.id} [${a.source}/${a.type}] "${a.fileName}": tags=[${a.tags.join(',')}] description="${a.description}"`,
          )
          .join('\n');

  const systemPrompt = `You are a professional video editor AI for e-commerce short videos (15s max, 30fps).
Given a storyboard and an asset library, create a clip assembly plan.

Rules:
- Match each scene to the most semantically relevant available asset
- If no suitable asset exists, set assetId to null and needsGeneration to true
- Durations must sum to ≤ 450 frames (15s at 30fps)
- Prefer faster cuts for energetic products, slower for luxury/emotional
- transition: one of "cut","fade","dissolve","slide","zoom"
- transitionDurationFrames: 0 for cut, 8-15 for others
- matchScore: 0.0-1.0 (1.0 = perfect match)
- suggestedBgmMood: one of "energetic","calm","emotional","professional","playful","cinematic"

Respond ONLY with valid JSON matching this schema:
{
  "clips": [
    {
      "sceneIndex": number,
      "sceneTitle": string,
      "sceneDescription": string,
      "assetId": string | null,
      "assetType": "image"|"video"|"generated"|"placeholder",
      "matchReason": string,
      "matchScore": number,
      "durationFrames": number,
      "transition": "cut"|"fade"|"dissolve"|"slide"|"zoom",
      "transitionDurationFrames": number,
      "needsGeneration": boolean
    }
  ],
  "summary": string,
  "suggestedBgmMood": string
}`;

  const userPrompt = `Product: ${scriptRow.productTitle} (${scriptRow.productCategory})
Tone: ${scriptRow.tone}
Style: ${scriptRow.stylePreset ?? 'commercial'}

STORYBOARD SCENES:
${scenesText}

AVAILABLE ASSETS:
${assetsText}

Build the clip assembly plan. Total duration must be ≤ 450 frames.`;

  // Upsert with 'assembling' status before LLM call
  const existing = await db.select().from(clipPlans).where(eq(clipPlans.scriptId, scriptId));
  const planId = existing.length > 0 ? existing[0]!.id : randomUUID();

  if (existing.length > 0) {
    await db
      .update(clipPlans)
      .set({ status: 'assembling', errorMessage: null, updatedAt: Date.now() })
      .where(eq(clipPlans.scriptId, scriptId));
  } else {
    const tenant = c.get('tenant');
    await db.insert(clipPlans).values({ id: planId, tenantId: tenant?.id ?? '', scriptId, status: 'assembling' });
  }

  // Return 202 — assembly runs in background via setImmediate
  setImmediate(async () => {
    try {
      const cfg = resolveLLMConfig({ maxTokens: 2048, temperature: 0.3 });
      const llm = createLLMClient({ ...cfg, maxTokens: cfg.maxTokens ?? 2048, temperature: cfg.temperature ?? 0.3 });

      const response = await llm.complete({
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        responseFormat: 'json_object',
        temperature: 0.3,
        maxTokens: 2048,
      });

      // Parse + sanitise LLM output
      let raw: { clips?: unknown[]; summary?: string; suggestedBgmMood?: string } = {};
      try {
        raw = JSON.parse(response.content) as typeof raw;
      } catch {
        throw new Error('LLM returned invalid JSON');
      }

      const rawClips = Array.isArray(raw.clips) ? raw.clips : [];
      const fps = 30;

      const clips: ClipEntry[] = rawClips.map((c: unknown, i) => {
        const entry = (typeof c === 'object' && c !== null ? c : {}) as Record<string, unknown>;
        const sceneIdx = typeof entry['sceneIndex'] === 'number' ? entry['sceneIndex'] : i;
        const scene = storyboardScenes.find((s) => s.index === sceneIdx) ?? storyboardScenes[i];
        const assetId = typeof entry['assetId'] === 'string' ? entry['assetId'] : null;
        const matched = assetId ? assetCatalogue.find((a) => a.id === assetId) : null;

        return {
          sceneIndex: sceneIdx,
          sceneTitle: typeof entry['sceneTitle'] === 'string' ? entry['sceneTitle'] : (scene?.title ?? `Scene ${sceneIdx}`),
          sceneDescription: typeof entry['sceneDescription'] === 'string' ? entry['sceneDescription'] : (scene?.description ?? ''),
          assetId: matched ? assetId : null,
          assetType: matched
            ? (matched.source === 'generated' ? 'generated' : matched.type as 'image' | 'video')
            : 'placeholder',
          assetUrl: matched?.url ?? '',
          matchReason: typeof entry['matchReason'] === 'string' ? entry['matchReason'] : '自动匹配',
          matchScore: clamp(typeof entry['matchScore'] === 'number' ? entry['matchScore'] : 0.5, 0, 1),
          durationFrames: clamp(
            typeof entry['durationFrames'] === 'number' ? entry['durationFrames'] : (scene?.estimatedDurationFrames ?? 90),
            15, 180,
          ),
          transition: (['cut', 'fade', 'dissolve', 'slide', 'zoom'] as TransitionType[]).includes(
            entry['transition'] as TransitionType,
          ) ? (entry['transition'] as TransitionType) : 'cut',
          transitionDurationFrames: clamp(
            typeof entry['transitionDurationFrames'] === 'number' ? entry['transitionDurationFrames'] : 0,
            0, 15,
          ),
          needsGeneration: matched === null,
        };
      });

      // If LLM returned no clips, build fallback from storyboard
      const finalClips: ClipEntry[] = clips.length > 0
        ? clips
        : storyboardScenes.map((s, i) => ({
            sceneIndex: s.index,
            sceneTitle: s.title ?? `Scene ${i}`,
            sceneDescription: s.description,
            assetId: null,
            assetType: 'placeholder' as const,
            assetUrl: '',
            matchReason: '暂无素材',
            matchScore: 0,
            durationFrames: clamp(s.estimatedDurationFrames ?? 90, 15, 180),
            transition: 'cut' as const,
            transitionDurationFrames: 0,
            needsGeneration: true,
          }));

      const totalDurationFrames = finalClips.reduce(
        (sum, clip) => sum + clip.durationFrames + clip.transitionDurationFrames,
        0,
      );

      const plan: ClipAssemblyPlan = {
        scriptId,
        totalDurationFrames,
        fps,
        clips: finalClips,
        summary: typeof raw.summary === 'string' ? raw.summary : `已为 ${finalClips.length} 个分镜生成剪辑方案`,
        suggestedBgmMood: typeof raw.suggestedBgmMood === 'string' ? raw.suggestedBgmMood : 'energetic',
        assembledAt: Date.now(),
      };

      await db
        .update(clipPlans)
        .set({ planJson: JSON.stringify(plan), status: 'completed', updatedAt: Date.now() })
        .where(eq(clipPlans.scriptId, scriptId));

      metrics.inc('clip_assemblies_completed');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await db
        .update(clipPlans)
        .set({ status: 'failed', errorMessage: msg, updatedAt: Date.now() })
        .where(eq(clipPlans.scriptId, scriptId));
      metrics.inc('clip_assemblies_failed');
    }
  });

  metrics.inc('clip_assemblies_total');
  return c.json({ planId, scriptId, status: 'assembling' }, 202);
});
// ── GET /api/clip/readiness/:scriptId ────────────────────────

clipRoute.get('/readiness/:scriptId', async (c) => {
  const scriptId = c.req.param('scriptId');

  const scriptRows = await db
    .select({ storyboardJson: scripts.storyboardJson })
    .from(scripts)
    .where(eq(scripts.id, scriptId));
  if (scriptRows.length === 0) return c.json({ error: 'Script not found' }, 404);
  const scriptRow = scriptRows[0]!;

  const storyboard = scriptRow.storyboardJson
    ? (JSON.parse(scriptRow.storyboardJson) as { scenes?: unknown[] })
    : null;
  const sceneCount = storyboard?.scenes?.length ?? 0;

  const [clipPlanRows, bgmRows, ttsRows] = await Promise.all([
    db.select().from(clipPlans).where(eq(clipPlans.scriptId, scriptId)),
    db.select().from(bgmAssignments).where(eq(bgmAssignments.scriptId, scriptId)),
    db
      .select({ id: ttsJobs.id, status: ttsJobs.status })
      .from(ttsJobs)
      .where(eq(ttsJobs.scriptId, scriptId))
      .orderBy(desc(ttsJobs.createdAt))
      .limit(1),
  ]);

  const clipPlanRow = clipPlanRows[0] ?? null;
  const bgmRow = bgmRows[0] ?? null;
  const ttsRow = ttsRows[0] ?? null;

  let plan: ClipAssemblyPlan | null = null;
  if (clipPlanRow?.planJson) {
    try { plan = JSON.parse(clipPlanRow.planJson) as ClipAssemblyPlan; } catch { /* */ }
  }

  const readyClips = plan?.clips.filter((clip) => !clip.needsGeneration).length ?? 0;
  const totalDurationSec = plan
    ? Math.round((plan.totalDurationFrames / plan.fps) * 10) / 10
    : 0;

  return c.json({
    scriptId,
    sceneCount,
    hasClipPlan: clipPlanRow?.status === 'completed',
    hasBgm: !!bgmRow,
    hasTts: ttsRow?.status === 'completed',
    clipPlanStatus: clipPlanRow?.status ?? null,
    ttsStatus: ttsRow?.status ?? null,
    readyClips,
    totalClips: plan?.clips.length ?? 0,
    totalDurationSec,
    bgmTrackId: bgmRow?.trackId ?? null,
  });
});
// ── GET /api/clip/plan/:scriptId ──────────────────────────────

clipRoute.get('/plan/:scriptId', async (c) => {
  const { scriptId } = c.req.param();
  const rows = await db.select().from(clipPlans).where(eq(clipPlans.scriptId, scriptId));

  if (rows.length === 0) return c.json({ error: 'No clip plan found' }, 404);

  const row = rows[0]!;
  let plan: ClipAssemblyPlan | null = null;
  try {
    plan = JSON.parse(row.planJson) as ClipAssemblyPlan;
  } catch { /* plan stays null */ }

  return c.json({
    id: row.id,
    scriptId: row.scriptId,
    status: row.status,
    errorMessage: row.errorMessage,
    plan,
    updatedAt: row.updatedAt,
  });
});
