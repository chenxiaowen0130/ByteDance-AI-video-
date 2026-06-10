import { Hono } from 'hono';
import { db } from 'db';
import { scripts, projects } from 'db';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { validateJson } from '../middleware/zod-validator';
import { randomUUID } from 'crypto';
import { buildCompositionFromScene, createLLMClient, type StylePreset, type StoryboardGenerationOutput } from 'agent-core';
import type { SceneComposition } from 'shared';
import * as metrics from '../lib/metrics';
import { writeTrace } from '../lib/trace';
import { resolveLLMConfig } from '../lib/llm-config';
import { enqueueScriptGeneration } from 'queue';
import { sanitizePromptInput } from '../lib/sanitize-prompt';
import { getTenant } from '../lib/tenant-context';

function parseJsonSafe<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function asStylePreset(raw: string | null | undefined): StylePreset {
  const allowed: StylePreset[] = ['cinematic', 'commercial', 'documentary', 'anime', 'luxury', 'tech'];
  if (raw && allowed.includes(raw as StylePreset)) return raw as StylePreset;
  return 'commercial';
}

function reindexScenes(
  scenes: StoryboardGenerationOutput['scenes'],
): StoryboardGenerationOutput['scenes'] {
  return scenes.map((scene, index) => ({ ...scene, index }));
}

function rebuildAllCompositions(
  scenes: StoryboardGenerationOutput['scenes'],
  style: StylePreset,
): SceneComposition[] {
  return scenes.map((scene) => buildCompositionFromScene(scene, style));
}

function clampIndex(index: number, max: number): number {
  if (max <= 0) return 0;
  return Math.max(0, Math.min(index, max));
}

export const scriptsRoute = new Hono();

// ── Zod schemas ──────────────────────────────────────────────

const GenerateScriptSchema = z.object({
  projectId:       z.string().uuid(),
  prompt:          z.string().min(1).max(2000),
  productTitle:    z.string().max(200).optional(),
  productCategory: z.string().max(100).optional(),
  tone:            z.enum(['professional', 'casual', 'humorous', 'emotional']).optional(),
  targetAudience:  z.string().max(200).optional(),
  durationTarget:  z.number().int().min(5).max(120).optional(),
  stylePreset:     z.enum(['cinematic', 'commercial', 'documentary', 'anime', 'luxury', 'tech']).optional(),
});

const CompareScriptSchema = GenerateScriptSchema.extend({
  stylePresetA: z.enum(['cinematic', 'commercial', 'documentary', 'anime', 'luxury', 'tech']).optional(),
  stylePresetB: z.enum(['cinematic', 'commercial', 'documentary', 'anime', 'luxury', 'tech']).optional(),
});

// POST /api/scripts/generate
scriptsRoute.post('/generate', validateJson(GenerateScriptSchema), async (c) => {
  const body = c.get('validatedBody') as z.infer<typeof GenerateScriptSchema>;

  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);

  // Verify project belongs to the tenant
  const [project] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.id, body.projectId), eq(projects.tenantId, tenant.id)))
    .limit(1);
  if (!project) return c.json({ error: 'Project not found' }, 404);

  // Sanitize prompt to prevent injection attacks before DB insert and LLM call
  const safePrompt = sanitizePromptInput(body.prompt, 2000);
  const safeProductTitle = body.productTitle ? sanitizePromptInput(body.productTitle, 200) : '';

  const id = randomUUID();
  const now = Date.now();

  // Insert pending record first
  await db.insert(scripts).values({
    id,
    tenantId: tenant.id,
    projectId: body.projectId,
    prompt: safePrompt,
    productTitle: safeProductTitle,
    productCategory: body.productCategory ?? 'generic',
    tone: body.tone ?? 'professional',
    targetAudience: body.targetAudience ?? 'general',
    durationTarget: body.durationTarget ?? 15,
    stylePreset: body.stylePreset ?? 'commercial',
    status: 'generating',
    createdAt: now,
    updatedAt: now,
  });

  // Enqueue generation job (InMemoryAdapter runs it in-process; BullMQ dispatches to worker)
  await enqueueScriptGeneration({
    scriptId: id,
    projectId: body.projectId,
    prompt: safePrompt,
    productTitle: safeProductTitle,
    productCategory: body.productCategory ?? 'generic',
    tone: body.tone ?? 'professional',
    targetAudience: body.targetAudience ?? 'general',
    durationTarget: body.durationTarget ?? 15,
    stylePreset: body.stylePreset ?? 'commercial',
  });
  metrics.inc('script_generations');

  return c.json({ id, status: 'processing' }, 202);
});

// GET /api/scripts/:id
scriptsRoute.get('/:id', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);
  const id = c.req.param('id');
  const [script] = await db.select().from(scripts)
    .where(and(eq(scripts.id, id), eq(scripts.tenantId, tenant.id)));
  if (!script) return c.json({ error: 'Script not found' }, 404);
  return c.json(script);
});

// GET /api/scripts?projectId=xxx
scriptsRoute.get('/', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);

  const projectId = c.req.query('projectId');
  const query = projectId
    ? db.select().from(scripts).where(and(eq(scripts.projectId, projectId), eq(scripts.tenantId, tenant.id)))
    : db.select().from(scripts).where(eq(scripts.tenantId, tenant.id));
  const all = await query;
  return c.json({ scripts: all });
});

// ── POST /api/scripts/compare ────────────────────────────────
// Generate two variants (A/B) with different style presets.
scriptsRoute.post('/compare', validateJson(CompareScriptSchema), async (c) => {
  const body = c.get('validatedBody') as z.infer<typeof CompareScriptSchema>;


  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);

  // Verify project belongs to the tenant
  const [project] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.id, body.projectId), eq(projects.tenantId, tenant.id)))
    .limit(1);
  if (!project) return c.json({ error: 'Project not found' }, 404);

  const styleA = body.stylePresetA ?? 'commercial';
  const styleB = body.stylePresetB ?? 'cinematic';
  const now = Date.now();

  const idA = randomUUID();
  const idB = randomUUID();

  const baseValues = {
    tenantId: tenant.id,
    projectId: body.projectId,
    prompt: body.prompt,
    productTitle: body.productTitle ?? '',
    productCategory: body.productCategory ?? 'generic',
    tone: body.tone ?? 'professional',
    targetAudience: body.targetAudience ?? 'general',
    durationTarget: body.durationTarget ?? 15,
    status: 'generating' as const,
  };

  await db.insert(scripts).values([
    { ...baseValues, id: idA, stylePreset: styleA, createdAt: now, updatedAt: now },
    { ...baseValues, id: idB, stylePreset: styleB, createdAt: now + 1, updatedAt: now + 1 },
  ]);

  metrics.inc('ab_compare_requests');

  await Promise.all([
    enqueueScriptGeneration({
      scriptId: idA, projectId: body.projectId, prompt: body.prompt,
      productTitle: body.productTitle ?? '', productCategory: body.productCategory ?? 'generic',
      tone: body.tone ?? 'professional', targetAudience: body.targetAudience ?? 'general',
      durationTarget: body.durationTarget ?? 15, stylePreset: styleA,
    }),
    enqueueScriptGeneration({
      scriptId: idB, projectId: body.projectId, prompt: body.prompt,
      productTitle: body.productTitle ?? '', productCategory: body.productCategory ?? 'generic',
      tone: body.tone ?? 'professional', targetAudience: body.targetAudience ?? 'general',
      durationTarget: body.durationTarget ?? 15, stylePreset: styleB,
    }),
  ]);

  return c.json(
    {
      variantA: { id: idA, stylePreset: styleA },
      variantB: { id: idB, stylePreset: styleB },
    },
    202,
  );
});

// ── POST /api/scripts/:id/review ─────────────────────────────
// Content compliance review — enqueues to LLM-based compliance check queue.
scriptsRoute.post('/:id/review', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);
  const id = c.req.param('id');
  const [script] = await db.select().from(scripts)
    .where(and(eq(scripts.id, id), eq(scripts.tenantId, tenant.id)));
  if (!script) return c.json({ error: 'Script not found' }, 404);

  if (script.status !== 'completed') {
    return c.json({ error: 'Script is not yet completed' }, 409);
  }

  // Enqueue to LLM-based compliance check (not keyword matching)
  const reviewId = `review-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const scriptContent = [
    script.scriptJson ?? '',
    script.storyboardJson ?? '',
    script.prompt,
  ].join('\n');

  const { enqueueComplianceCheck } = await import('queue');
  await enqueueComplianceCheck({
    reviewId,
    scriptId: id,
    scriptContent,
  });

  metrics.inc('compliance_checks_enqueued');

  return c.json({ reviewId, scriptId: id, status: 'checking' }, 202);
});

// ── POST /api/scripts/:id/regenerate ─────────────────────────
// Regenerate whole script/storyboard/compositions in-place for fast iteration.
scriptsRoute.post('/:id/regenerate', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);
  const id = c.req.param('id');
  const body: {
    prompt?: string;
    productTitle?: string;
    productCategory?: string;
    tone?: string;
    targetAudience?: string;
    durationTarget?: number;
    stylePreset?: string;
  } = await c.req.json<{
    prompt?: string;
    productTitle?: string;
    productCategory?: string;
    tone?: string;
    targetAudience?: string;
    durationTarget?: number;
    stylePreset?: string;
  }>().catch(() => ({}));

  const [existing] = await db.select().from(scripts)
    .where(and(eq(scripts.id, id), eq(scripts.tenantId, tenant.id)));
  if (!existing) return c.json({ error: 'Script not found' }, 404);

  const durationTarget = body.durationTarget ?? existing.durationTarget;
  if (!Number.isFinite(durationTarget) || durationTarget <= 0) {
    return c.json({ error: 'durationTarget must be a positive number' }, 400);
  }

  const merged = {
    prompt: body.prompt ?? existing.prompt,
    productTitle: body.productTitle ?? existing.productTitle,
    productCategory: body.productCategory ?? existing.productCategory,
    tone: body.tone ?? existing.tone,
    targetAudience: body.targetAudience ?? existing.targetAudience,
    durationTarget,
    stylePreset: body.stylePreset ?? existing.stylePreset,
  };

  await db
    .update(scripts)
    .set({
      ...merged,
      status: 'generating',
      errorMessage: null,
      updatedAt: Date.now(),
    })
    .where(eq(scripts.id, id));

  metrics.inc('script_regeneration_requests');
  await enqueueScriptGeneration({
    scriptId: id,
    projectId: existing.projectId,
    prompt: merged.prompt,
    productTitle: merged.productTitle,
    productCategory: merged.productCategory ?? 'generic',
    tone: merged.tone ?? 'professional',
    targetAudience: merged.targetAudience ?? 'general',
    durationTarget: merged.durationTarget,
    stylePreset: merged.stylePreset ?? 'commercial',
  });

  return c.json({ id, status: 'processing' }, 202);
});

// ── POST /api/scripts/:id/regenerate-scene ───────────────────
// Fast scene-level regeneration from edited storyboard scene fields.
scriptsRoute.post('/:id/regenerate-scene', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);
  const id = c.req.param('id');
  const body = await c.req.json<{
    sceneIndex: number;
    patch?: Partial<StoryboardGenerationOutput['scenes'][number]>;
    stylePreset?: string;
    regenerationMode?: 'full' | 'visual-only';
  }>();

  if (!Number.isInteger(body.sceneIndex) || body.sceneIndex < 0) {
    return c.json({ error: 'sceneIndex must be a non-negative integer' }, 400);
  }

  const [existing] = await db.select().from(scripts)
    .where(and(eq(scripts.id, id), eq(scripts.tenantId, tenant.id)));
  if (!existing) return c.json({ error: 'Script not found' }, 404);

  const storyboard = parseJsonSafe<StoryboardGenerationOutput>(existing.storyboardJson, { scenes: [] });
  if (!Array.isArray(storyboard.scenes) || storyboard.scenes.length === 0) {
    return c.json({ error: 'Storyboard not found on this script' }, 409);
  }

  const scenePos = storyboard.scenes.findIndex((scene) => scene.index === body.sceneIndex);
  if (scenePos < 0) {
    return c.json({ error: `Scene index ${body.sceneIndex} not found` }, 404);
  }

  const currentScene = storyboard.scenes[scenePos]!;
  const patch = body.patch ?? {};
  const regenerationMode = body.regenerationMode ?? 'full';

  const visualOnlyPatch: Partial<StoryboardGenerationOutput['scenes'][number]> = {
    durationInFrames: patch.durationInFrames,
    promptText: patch.promptText,
    cameraMotion: patch.cameraMotion,
    transition: patch.transition,
  };

  const effectivePatch = regenerationMode === 'visual-only' ? visualOnlyPatch : patch;
  const updatedScene = {
    ...currentScene,
    ...effectivePatch,
    index: currentScene.index,
  };

  if (!Number.isFinite(updatedScene.durationInFrames) || updatedScene.durationInFrames <= 0) {
    return c.json({ error: 'durationInFrames must be a positive number' }, 400);
  }

  const updatedStoryboard: StoryboardGenerationOutput = {
    scenes: storyboard.scenes.map((scene, idx) => (idx === scenePos ? updatedScene : scene)),
  };

  const style = asStylePreset(body.stylePreset ?? existing.stylePreset);
  const updatedComposition = buildCompositionFromScene(updatedScene, style);
  const previousCompositions = parseJsonSafe<SceneComposition[]>(existing.compositionsJson, []);
  const updatedCompositions =
    previousCompositions.length === updatedStoryboard.scenes.length
      ? previousCompositions.map((composition, idx) => (idx === scenePos ? updatedComposition : composition))
      : updatedStoryboard.scenes.map((scene, idx) => (idx === scenePos ? updatedComposition : buildCompositionFromScene(scene, style)));

  metrics.inc('scene_regeneration_requests');
  const t0 = Date.now();
  await writeTrace(id, 'scene_regeneration', 'started', {
    inputJson: JSON.stringify({ sceneIndex: body.sceneIndex, stylePreset: style, regenerationMode }),
  });

  await db
    .update(scripts)
    .set({
      storyboardJson: JSON.stringify(updatedStoryboard),
      compositionsJson: JSON.stringify(updatedCompositions),
      updatedAt: Date.now(),
    })
    .where(eq(scripts.id, id));

  await writeTrace(id, 'scene_regeneration', 'completed', {
    latencyMs: Date.now() - t0,
    outputJson: JSON.stringify({ sceneIndex: body.sceneIndex }),
  });

  return c.json({
    id,
    sceneIndex: body.sceneIndex,
    regenerationMode,
    scene: updatedScene,
    composition: updatedComposition,
    storyboard: updatedStoryboard,
    compositions: updatedCompositions,
  });
});

// ── POST /api/scripts/:id/insert-scene ───────────────────────
// Insert a scene after a target scene index and persist storyboard/compositions.
scriptsRoute.post('/:id/insert-scene', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);
  const id = c.req.param('id');
  const body = await c.req.json<{
    afterSceneIndex: number;
    patch?: Partial<StoryboardGenerationOutput['scenes'][number]>;
    stylePreset?: string;
  }>();

  if (!Number.isInteger(body.afterSceneIndex) || body.afterSceneIndex < 0) {
    return c.json({ error: 'afterSceneIndex must be a non-negative integer' }, 400);
  }

  const [existing] = await db.select().from(scripts)
    .where(and(eq(scripts.id, id), eq(scripts.tenantId, tenant.id)));
  if (!existing) return c.json({ error: 'Script not found' }, 404);

  const storyboard = parseJsonSafe<StoryboardGenerationOutput>(existing.storyboardJson, { scenes: [] });
  if (!Array.isArray(storyboard.scenes) || storyboard.scenes.length === 0) {
    return c.json({ error: 'Storyboard not found on this script' }, 409);
  }

  const anchorPos = storyboard.scenes.findIndex((scene) => scene.index === body.afterSceneIndex);
  if (anchorPos < 0) {
    return c.json({ error: `Scene index ${body.afterSceneIndex} not found` }, 404);
  }

  const source = storyboard.scenes[anchorPos]!;
  const patch = body.patch ?? {};
  const insertedScene = {
    ...source,
    title: patch.title ?? `Scene ${anchorPos + 2}`,
    description: patch.description ?? source.description,
    durationInFrames: patch.durationInFrames ?? source.durationInFrames,
    promptText: patch.promptText ?? source.promptText,
    cameraMotion: patch.cameraMotion ?? source.cameraMotion,
    transition: patch.transition ?? source.transition,
  };

  if (!Number.isFinite(insertedScene.durationInFrames) || insertedScene.durationInFrames <= 0) {
    return c.json({ error: 'durationInFrames must be a positive number' }, 400);
  }

  const nextScenes = [...storyboard.scenes];
  nextScenes.splice(anchorPos + 1, 0, insertedScene);
  const reindexed = reindexScenes(nextScenes);
  const style = asStylePreset(body.stylePreset ?? existing.stylePreset);

  const previousCompositions = parseJsonSafe<SceneComposition[]>(existing.compositionsJson, []);
  const insertedComposition = buildCompositionFromScene(reindexed[anchorPos + 1]!, style);
  const updatedCompositions = previousCompositions.length === storyboard.scenes.length
    ? [
      ...previousCompositions.slice(0, anchorPos + 1),
      insertedComposition,
      ...previousCompositions.slice(anchorPos + 1),
    ]
    : rebuildAllCompositions(reindexed, style);

  metrics.inc('scene_insert_requests');
  const t0 = Date.now();
  await writeTrace(id, 'scene_insert', 'started', {
    inputJson: JSON.stringify({ afterSceneIndex: body.afterSceneIndex }),
  });

  await db
    .update(scripts)
    .set({
      storyboardJson: JSON.stringify({ scenes: reindexed }),
      compositionsJson: JSON.stringify(updatedCompositions),
      updatedAt: Date.now(),
    })
    .where(eq(scripts.id, id));

  await writeTrace(id, 'scene_insert', 'completed', {
    latencyMs: Date.now() - t0,
    outputJson: JSON.stringify({ insertedSceneIndex: anchorPos + 1 }),
  });

  return c.json({
    id,
    insertedSceneIndex: anchorPos + 1,
    storyboard: { scenes: reindexed },
    compositions: updatedCompositions,
  });
});

// ── POST /api/scripts/:id/remove-scene ───────────────────────
// Remove a scene by index and persist storyboard/compositions.
scriptsRoute.post('/:id/remove-scene', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);
  const id = c.req.param('id');
  const body = await c.req.json<{
    sceneIndex: number;
    stylePreset?: string;
  }>();

  if (!Number.isInteger(body.sceneIndex) || body.sceneIndex < 0) {
    return c.json({ error: 'sceneIndex must be a non-negative integer' }, 400);
  }

  const [existing] = await db.select().from(scripts)
    .where(and(eq(scripts.id, id), eq(scripts.tenantId, tenant.id)));
  if (!existing) return c.json({ error: 'Script not found' }, 404);

  const storyboard = parseJsonSafe<StoryboardGenerationOutput>(existing.storyboardJson, { scenes: [] });
  if (!Array.isArray(storyboard.scenes) || storyboard.scenes.length === 0) {
    return c.json({ error: 'Storyboard not found on this script' }, 409);
  }
  if (storyboard.scenes.length <= 1) {
    return c.json({ error: 'At least one scene is required' }, 409);
  }

  const removePos = storyboard.scenes.findIndex((scene) => scene.index === body.sceneIndex);
  if (removePos < 0) {
    return c.json({ error: `Scene index ${body.sceneIndex} not found` }, 404);
  }

  const remaining = storyboard.scenes.filter((_, idx) => idx !== removePos);
  const reindexed = reindexScenes(remaining);
  const style = asStylePreset(body.stylePreset ?? existing.stylePreset);

  const previousCompositions = parseJsonSafe<SceneComposition[]>(existing.compositionsJson, []);
  const updatedCompositions = previousCompositions.length === storyboard.scenes.length
    ? previousCompositions.filter((_, idx) => idx !== removePos)
    : rebuildAllCompositions(reindexed, style);

  const nextActiveSceneIndex = Math.min(body.sceneIndex, reindexed.length - 1);

  metrics.inc('scene_remove_requests');
  const t0 = Date.now();
  await writeTrace(id, 'scene_remove', 'started', {
    inputJson: JSON.stringify({ sceneIndex: body.sceneIndex }),
  });

  await db
    .update(scripts)
    .set({
      storyboardJson: JSON.stringify({ scenes: reindexed }),
      compositionsJson: JSON.stringify(updatedCompositions),
      updatedAt: Date.now(),
    })
    .where(eq(scripts.id, id));

  await writeTrace(id, 'scene_remove', 'completed', {
    latencyMs: Date.now() - t0,
    outputJson: JSON.stringify({ removedSceneIndex: body.sceneIndex, nextActiveSceneIndex }),
  });

  return c.json({
    id,
    removedSceneIndex: body.sceneIndex,
    nextActiveSceneIndex,
    storyboard: { scenes: reindexed },
    compositions: updatedCompositions,
  });
});

// ── POST /api/scripts/:id/move-scene ─────────────────────────
// Move scene from one index to another and persist storyboard/compositions.
scriptsRoute.post('/:id/move-scene', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);
  const id = c.req.param('id');
  const body = await c.req.json<{
    fromSceneIndex: number;
    toSceneIndex: number;
    stylePreset?: string;
  }>();

  if (!Number.isInteger(body.fromSceneIndex) || body.fromSceneIndex < 0) {
    return c.json({ error: 'fromSceneIndex must be a non-negative integer' }, 400);
  }
  if (!Number.isInteger(body.toSceneIndex) || body.toSceneIndex < 0) {
    return c.json({ error: 'toSceneIndex must be a non-negative integer' }, 400);
  }

  const [existing] = await db.select().from(scripts)
    .where(and(eq(scripts.id, id), eq(scripts.tenantId, tenant.id)));
  if (!existing) return c.json({ error: 'Script not found' }, 404);

  const storyboard = parseJsonSafe<StoryboardGenerationOutput>(existing.storyboardJson, { scenes: [] });
  if (!Array.isArray(storyboard.scenes) || storyboard.scenes.length === 0) {
    return c.json({ error: 'Storyboard not found on this script' }, 409);
  }

  const fromPos = storyboard.scenes.findIndex((scene) => scene.index === body.fromSceneIndex);
  if (fromPos < 0) {
    return c.json({ error: `Scene index ${body.fromSceneIndex} not found` }, 404);
  }

  const toPosRequested = storyboard.scenes.findIndex((scene) => scene.index === body.toSceneIndex);
  if (toPosRequested < 0) {
    return c.json({ error: `Scene index ${body.toSceneIndex} not found` }, 404);
  }

  const toPos = clampIndex(toPosRequested, storyboard.scenes.length - 1);
  if (fromPos === toPos) {
    return c.json({
      id,
      fromSceneIndex: body.fromSceneIndex,
      toSceneIndex: body.toSceneIndex,
      storyboard,
      compositions: parseJsonSafe<SceneComposition[]>(existing.compositionsJson, []),
    });
  }

  const movedScenes = [...storyboard.scenes];
  const [movedScene] = movedScenes.splice(fromPos, 1);
  movedScenes.splice(toPos, 0, movedScene!);
  const reindexed = reindexScenes(movedScenes);

  const previousCompositions = parseJsonSafe<SceneComposition[]>(existing.compositionsJson, []);
  const style = asStylePreset(body.stylePreset ?? existing.stylePreset);
  const updatedCompositions = previousCompositions.length === storyboard.scenes.length
    ? (() => {
      const reordered = [...previousCompositions];
      const [movedComposition] = reordered.splice(fromPos, 1);
      reordered.splice(toPos, 0, movedComposition!);
      return reordered;
    })()
    : rebuildAllCompositions(reindexed, style);

  metrics.inc('scene_move_requests');
  const t0 = Date.now();
  await writeTrace(id, 'scene_move', 'started', {
    inputJson: JSON.stringify({ fromSceneIndex: body.fromSceneIndex, toSceneIndex: body.toSceneIndex }),
  });

  await db
    .update(scripts)
    .set({
      storyboardJson: JSON.stringify({ scenes: reindexed }),
      compositionsJson: JSON.stringify(updatedCompositions),
      updatedAt: Date.now(),
    })
    .where(eq(scripts.id, id));

  await writeTrace(id, 'scene_move', 'completed', {
    latencyMs: Date.now() - t0,
    outputJson: JSON.stringify({ fromSceneIndex: body.fromSceneIndex, toSceneIndex: body.toSceneIndex }),
  });

  return c.json({
    id,
    fromSceneIndex: body.fromSceneIndex,
    toSceneIndex: body.toSceneIndex,
    storyboard: { scenes: reindexed },
    compositions: updatedCompositions,
  });
});

// ── POST /api/scripts/:id/replace-storyboard ────────────────
// Replace storyboard in one request and rebuild all compositions.
scriptsRoute.post('/:id/replace-storyboard', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);
  const id = c.req.param('id');
  const body = await c.req.json<{
    storyboard: StoryboardGenerationOutput;
    stylePreset?: string;
  }>();

  if (!body.storyboard || !Array.isArray(body.storyboard.scenes) || body.storyboard.scenes.length === 0) {
    return c.json({ error: 'storyboard.scenes is required and must be non-empty' }, 400);
  }

  const [existing] = await db.select().from(scripts)
    .where(and(eq(scripts.id, id), eq(scripts.tenantId, tenant.id)));
  if (!existing) return c.json({ error: 'Script not found' }, 404);

  const reindexedScenes = reindexScenes(body.storyboard.scenes);
  const hasInvalidDuration = reindexedScenes.some(
    (scene) => !Number.isFinite(scene.durationInFrames) || scene.durationInFrames <= 0,
  );
  if (hasInvalidDuration) {
    return c.json({ error: 'All scenes must have positive durationInFrames' }, 400);
  }

  const style = asStylePreset(body.stylePreset ?? existing.stylePreset);
  const compositions = rebuildAllCompositions(reindexedScenes, style);

  metrics.inc('storyboard_replace_requests');
  const t0 = Date.now();
  await writeTrace(id, 'storyboard_replace', 'started', {
    inputJson: JSON.stringify({ sceneCount: reindexedScenes.length }),
  });

  await db
    .update(scripts)
    .set({
      storyboardJson: JSON.stringify({ scenes: reindexedScenes }),
      compositionsJson: JSON.stringify(compositions),
      updatedAt: Date.now(),
    })
    .where(eq(scripts.id, id));

  await writeTrace(id, 'storyboard_replace', 'completed', {
    latencyMs: Date.now() - t0,
    outputJson: JSON.stringify({ sceneCount: reindexedScenes.length }),
  });

  return c.json({
    id,
    storyboard: { scenes: reindexedScenes },
    compositions,
  });
});

// ── POST /api/scripts/:id/iterate-from-feedback ──────────────
// Analyze user feedback (comments / reviews / danmu) and generate an
// improved script variant that incorporates the insights.

interface FeedbackAnalysis {
  painPoints: string[];
  highlights: string[];
  wishes: string[];
  themes: string[];
  overallSentiment: 'positive' | 'negative' | 'neutral' | 'mixed';
  iterationGuidance: string;
}

function sanitizeFeedbackItem(raw: string): string {
  // Truncate to 200 chars and strip control characters to prevent prompt injection
  return raw
    .slice(0, 200)
    // eslint-disable-next-line no-control-regex -- intentional control-character stripping for prompt safety
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .trim();
}

const ALLOWED_FEEDBACK_TYPES = new Set(['comments', 'ratings', 'reviews', 'suggestions', 'complaints']);

function buildFeedbackPrompt(
  feedbackType: string,
  feedbackItems: string[],
  originalPrompt: string,
  category: string,
  audience: string,
): string {
  const safeType = ALLOWED_FEEDBACK_TYPES.has(feedbackType) ? feedbackType : 'comments';
  const sanitizedItems = feedbackItems.map(sanitizeFeedbackItem);
  return `你是一位专业的电商视频内容策略师。

原始视频 Prompt：${originalPrompt}
产品类目：${category}
目标人群：${audience}

以下是来自用户的${safeType}（共 ${sanitizedItems.length} 条）：
${sanitizedItems.map((f, i) => `${i + 1}. ${f}`).join('\n')}

请分析这些反馈，提取结构化洞察，并给出剧本迭代方向。

返回 JSON（只返回 JSON，不含其他文字）：
{
  "painPoints": ["用户抱怨的问题1", "..."],
  "highlights": ["用户喜欢的点1", "..."],
  "wishes": ["用户期望的改进1", "..."],
  "themes": ["反馈主题1", "..."],
  "overallSentiment": "positive | negative | neutral | mixed",
  "iterationGuidance": "一段描述如何根据反馈优化下一版视频剧本的具体建议"
}`;
}

scriptsRoute.post('/:id/iterate-from-feedback', async (c) => {
  const id = c.req.param('id');

  let body: { feedbackItems?: unknown; feedbackType?: unknown } = {};
  try {
    body = await c.req.json<typeof body>();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  const feedbackItems = Array.isArray(body.feedbackItems)
    ? (body.feedbackItems as string[]).filter((f) => typeof f === 'string' && f.trim())
    : [];
  const feedbackType =
    typeof body.feedbackType === 'string' ? body.feedbackType : 'comments';

  if (feedbackItems.length === 0) {
    return c.json({ error: 'feedbackItems must be a non-empty string array' }, 400);
  }
  if (feedbackItems.length > 100) {
    return c.json({ error: 'Too many feedback items (max 100)' }, 400);
  }

  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);

  const [existing] = await db.select().from(scripts)
    .where(and(eq(scripts.id, id), eq(scripts.tenantId, tenant.id)));
  if (!existing) return c.json({ error: 'Script not found' }, 404);
  if (existing.status !== 'completed') {
    return c.json({ error: 'Script must be completed before iterating from feedback' }, 409);
  }

  metrics.inc('feedback_iteration_requests');

  // Step 1: Analyze feedback synchronously (one fast LLM call)
  const cfg = resolveLLMConfig();
  const llm = createLLMClient({
    provider: cfg.provider,
    apiKey: cfg.apiKey ?? '',
    modelName: 'default',
    baseUrl: '',
    maxTokens: 600,
    temperature: 0.3,
  });

  let analysis: FeedbackAnalysis;
  try {
    const analysisResp = await llm.complete({
      messages: [
        { role: 'system', content: '你是电商内容分析专家，只返回 JSON。' },
        {
          role: 'user',
          content: buildFeedbackPrompt(
            feedbackType,
            feedbackItems.slice(0, 50),
            existing.prompt,
            existing.productCategory,
            existing.targetAudience,
          ),
        },
      ],
      temperature: 0.3,
      maxTokens: 600,
      responseFormat: 'json_object',
    });
    const parsed = parseJsonSafe<Partial<FeedbackAnalysis>>(analysisResp.content, {});
    analysis = {
      painPoints: Array.isArray(parsed.painPoints) ? parsed.painPoints : [],
      highlights: Array.isArray(parsed.highlights) ? parsed.highlights : [],
      wishes: Array.isArray(parsed.wishes) ? parsed.wishes : [],
      themes: Array.isArray(parsed.themes) ? parsed.themes : [],
      overallSentiment: (['positive', 'negative', 'neutral', 'mixed'] as const).includes(
        parsed.overallSentiment as FeedbackAnalysis['overallSentiment'],
      )
        ? (parsed.overallSentiment as FeedbackAnalysis['overallSentiment'])
        : 'neutral',
      iterationGuidance: typeof parsed.iterationGuidance === 'string' ? parsed.iterationGuidance : '',
    };
  } catch {
    analysis = {
      painPoints: [],
      highlights: [],
      wishes: [],
      themes: feedbackItems.slice(0, 3),
      overallSentiment: 'neutral',
      iterationGuidance: `Incorporate user ${feedbackType} to improve the video script.`,
    };
  }

  // Step 2: Build enriched prompt and create a new script record
  const feedbackContext = [
    analysis.painPoints.length > 0 ? `Pain Points: ${analysis.painPoints.join('; ')}` : '',
    analysis.highlights.length > 0 ? `User Highlights: ${analysis.highlights.join('; ')}` : '',
    analysis.wishes.length > 0 ? `User Wishes: ${analysis.wishes.join('; ')}` : '',
    analysis.iterationGuidance ? `Iteration Guidance: ${analysis.iterationGuidance}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const enrichedPrompt = feedbackContext
    ? `${existing.prompt}\n\n[Feedback from ${feedbackItems.length} ${feedbackType}]\n${feedbackContext}`
    : existing.prompt;

  const newId = randomUUID();
  const now = Date.now();

  await db.insert(scripts).values({
    id: newId,
    projectId: existing.projectId,
    prompt: enrichedPrompt,
    productTitle: existing.productTitle,
    productCategory: existing.productCategory,
    tone: existing.tone,
    targetAudience: existing.targetAudience,
    durationTarget: existing.durationTarget,
    stylePreset: existing.stylePreset,
    status: 'generating',
    createdAt: now,
    updatedAt: now,
  });

  // Step 3: Enqueue script generation with feedback-enriched prompt
  await enqueueScriptGeneration({
    scriptId: newId,
    projectId: existing.projectId,
    prompt: enrichedPrompt,
    productTitle: existing.productTitle,
    productCategory: existing.productCategory ?? 'generic',
    tone: existing.tone ?? 'professional',
    targetAudience: existing.targetAudience ?? 'general',
    durationTarget: existing.durationTarget,
    stylePreset: existing.stylePreset ?? 'commercial',
  });
  metrics.inc('feedback_iteration_success');

  return c.json({ scriptId: newId, status: 'processing', analysis }, 202);
});

// ── POST /:id/restyle ───────────────────────────────────────────
// Rewrites every scene's visual promptText in the requested visual style.

type SceneRow = {
  index: number;
  title: string;
  promptText: string;
  [key: string]: unknown;
};

scriptsRoute.post('/:id/restyle', async (c) => {
  const { id } = c.req.param();
  let body: { style?: unknown; sceneIndexes?: unknown };
  try {
    body = await c.req.json() as { style?: unknown; sceneIndexes?: unknown };
  } catch {
    return c.json({ error: 'Invalid JSON' }, 400);
  }

  const style = typeof body.style === 'string'
    ? sanitizePromptInput(body.style.trim(), 200)
    : '';
  if (!style) return c.json({ error: 'style is required' }, 422);

  const sceneIndexes: number[] | null =
    Array.isArray(body.sceneIndexes) &&
    (body.sceneIndexes as unknown[]).every((x) => typeof x === 'number')
      ? (body.sceneIndexes as number[])
      : null;

  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);
  const [script] = await db.select().from(scripts)
    .where(and(eq(scripts.id, id), eq(scripts.tenantId, tenant.id)));
  if (!script) return c.json({ error: 'Script not found' }, 404);

  const storyboard = script.storyboardJson
    ? (JSON.parse(script.storyboardJson) as { scenes?: SceneRow[] })
    : null;
  if (!storyboard?.scenes?.length) return c.json({ error: 'No storyboard scenes found' }, 422);

  const targetScenes = sceneIndexes
    ? storyboard.scenes.filter((s) => sceneIndexes.includes(s.index))
    : storyboard.scenes;

  const cfg = resolveLLMConfig();
  const llm = createLLMClient({
    provider: cfg.provider,
    apiKey: cfg.apiKey ?? '',
    modelName: 'default',
    baseUrl: '',
    maxTokens: 1500,
    temperature: 0.7,
  });

  const systemPrompt = `You are a creative director specialising in ecommerce video aesthetics.
Rewrite scene visual prompts in the "${style}" visual style.
Rules:
- Keep subject, product, action, and commercial message identical
- Only change lighting, colour palette, mood, atmosphere, composition style
- Each rewritten prompt should be 1–3 vivid, photography-style sentences
Return JSON: { "results": [ { "index": <scene index number>, "promptText": "<rewritten prompt>" } ] }`;

  const userContent = `Restyle these ${targetScenes.length} scene(s):\n${targetScenes
    .map((s) => `Scene ${s.index}: ${s.promptText}`)
    .join('\n')}`;

  const updateMap = new Map<number, string>();
  try {
    const resp = await llm.complete({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userContent },
      ],
      responseFormat: 'json_object',
      temperature: 0.7,
      maxTokens: 1500,
    });
    const parsed = JSON.parse(resp.content) as { results?: Array<{ index: number; promptText: string }> };
    for (const r of parsed.results ?? []) {
      if (typeof r.index === 'number' && typeof r.promptText === 'string' && r.promptText.trim()) {
        updateMap.set(r.index, r.promptText.trim().slice(0, 1000));
      }
    }
  } catch { /* fallback below */ }

  // Fallback: append style as aesthetic modifier if LLM returned nothing for a scene
  for (const scene of targetScenes) {
    if (!updateMap.has(scene.index)) {
      updateMap.set(scene.index, `${scene.promptText}, ${style} aesthetic, cinematic lighting`);
    }
  }

  const updatedScenes = storyboard.scenes.map((scene) => {
    const newPrompt = updateMap.get(scene.index);
    return newPrompt ? { ...scene, promptText: newPrompt } : scene;
  });

  const updatedStoryboard = { ...storyboard, scenes: updatedScenes };

  await db
    .update(scripts)
    .set({ storyboardJson: JSON.stringify(updatedStoryboard), updatedAt: Date.now() })
    .where(eq(scripts.id, id));

  metrics.inc('scripts_restyled_total');

  return c.json({
    scriptId: id,
    style,
    scenesRestyled: updateMap.size,
    storyboard: updatedStoryboard,
  });
});
