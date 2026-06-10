import { Hono } from 'hono';
import { db, generatedAssets, scripts } from 'db';
import { and, eq } from 'drizzle-orm';
import { getTenant } from '../lib/tenant-context';
import { randomUUID } from 'crypto';
import {
  generateImage,
  generateVideo,
  generateVideoFromImage,
  synthesizeTTS,
} from '../lib/volcengine';
import path from 'path';
import fs from 'fs';
import * as metrics from '../lib/metrics';
import { writeTrace } from '../lib/trace';

export const generationRoute = new Hono();

type GenerationMode = 'text-to-image' | 'text-to-video' | 'image-to-video';

interface SceneInput {
  index: number;
  prompt: string;
  /** Used only for image-to-video mode */
  imageUrl?: string;
}

// ── POST /api/generate/scenes ────────────────────────────────
// Kick off AI visual generation for a list of storyboard scenes.
// Returns a batch immediately; generation runs in the background.
generationRoute.post('/scenes', async (c) => {
  const body = await c.req.json<{
    scriptId: string;
    scenes: SceneInput[];
    mode: GenerationMode;
  }>();

  if (!body.scriptId || !Array.isArray(body.scenes) || body.scenes.length === 0) {
    return c.json({ error: 'scriptId and scenes[] are required' }, 400);
  }

  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);

  metrics.inc('generation_scene_requests');

  // Verify the script exists and belongs to the tenant
  const [script] = await db.select({ id: scripts.id, tenantId: scripts.tenantId })
    .from(scripts)
    .where(and(eq(scripts.id, body.scriptId), eq(scripts.tenantId, tenant.id)));
  if (!script) return c.json({ error: 'Script not found' }, 404);

  const assetType: 'image' | 'video' =
    body.mode === 'text-to-image' ? 'image' : 'video';

  const batchId = randomUUID();
  const now = Date.now();

  // Create a 'pending' DB record for every scene
  const records: Array<{ id: string; sceneIndex: number }> = [];
  for (const scene of body.scenes) {
    const id = randomUUID();
    records.push({ id, sceneIndex: scene.index });
    await db.insert(generatedAssets).values({
      id,
      scriptId: body.scriptId,
      sceneIndex: scene.index,
      type: assetType,
      generationPrompt: scene.prompt,
      status: 'pending',
      createdAt: now,
    });
  }

  // Start background processing (non-blocking)
  setImmediate(() =>
    processScenes(
      records.map((r) => r.id),
      body.scenes,
      body.mode,
    ).catch((err) => console.error('[generation] processScenes error:', err)),
  );

  return c.json({ batchId, count: records.length, assetIds: records.map((r) => r.id) }, 202);
});

// ── POST /api/generate/tts ───────────────────────────────────
// Generate TTS narration from a script's text.
generationRoute.post('/tts', async (c) => {
  const body = await c.req.json<{ scriptId: string; text: string }>();
  if (!body.scriptId || !body.text) {
    return c.json({ error: 'scriptId and text are required' }, 400);
  }

  const id = randomUUID();
  const now = Date.now();

  await db.insert(generatedAssets).values({
    id,
    scriptId: body.scriptId,
    sceneIndex: -1, // -1 = narration track (not scene-specific)
    type: 'audio',
    generationPrompt: body.text.slice(0, 300),
    status: 'generating',
    createdAt: now,
  });

  setImmediate(() =>
    processTTS(id, body.text).catch((err) =>
      console.error('[generation] TTS error:', err),
    ),
  );

  return c.json({ id, status: 'generating' }, 202);
});

// ── GET /api/generate/scene-assets?scriptId= ────────────────
// Get all generated assets for a script (for polling from the client).
generationRoute.get('/scene-assets', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);
  const scriptId = c.req.query('scriptId');
  if (!scriptId) return c.json({ error: 'scriptId query param is required' }, 400);

  const rows = await db
    .select()
    .from(generatedAssets)
    .where(and(eq(generatedAssets.scriptId, scriptId), eq(generatedAssets.tenantId, tenant.id)));

  return c.json({ assets: rows });
});

// ── GET /api/generate/:id ────────────────────────────────────
// Get a single generated asset by ID.
generationRoute.get('/:id', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);
  const id = c.req.param('id');
  const [row] = await db
    .select()
    .from(generatedAssets)
    .where(and(eq(generatedAssets.id, id), eq(generatedAssets.tenantId, tenant.id)));

  if (!row) return c.json({ error: 'Asset not found' }, 404);
  return c.json(row);
});

// ── POST /api/generate/retry/:assetId ────────────────────────
// Re-trigger generation for a single failed or stalled asset.
generationRoute.post('/retry/:assetId', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);
  const assetId = c.req.param('assetId');
  const body = await c.req.json<{ mode?: GenerationMode }>().catch(() => ({} as { mode?: GenerationMode }));

  const [asset] = await db
    .select()
    .from(generatedAssets)
    .where(and(eq(generatedAssets.id, assetId), eq(generatedAssets.tenantId, tenant.id)));

  if (!asset) return c.json({ error: 'Asset not found' }, 404);

  // Reset to pending
  await db
    .update(generatedAssets)
    .set({ status: 'pending', errorMessage: null, completedAt: null, publicUrl: null })
    .where(eq(generatedAssets.id, assetId));

  const mode: GenerationMode = body.mode ?? (asset.type === 'audio' ? 'text-to-image' : 'text-to-image');
  const prompt = asset.generationPrompt;

  if (asset.type === 'audio') {
    setImmediate(() =>
      processTTS(assetId, prompt).catch((e) => console.error('[retry] TTS:', e)),
    );
  } else {
    setImmediate(() =>
      processScenes([assetId], [{ index: asset.sceneIndex, prompt }], mode)
        .catch((e) => console.error('[retry] scene:', e)),
    );
  }

  return c.json({ id: assetId, status: 'pending' }, 202);
});

// ── Background workers ────────────────────────────────────────

async function processScenes(
  assetIds: string[],
  scenes: SceneInput[],
  mode: GenerationMode,
): Promise<void> {
  for (let i = 0; i < assetIds.length; i++) {
    const assetId = assetIds[i]!;
    const scene = scenes[i]!;

    await db
      .update(generatedAssets)
      .set({ status: 'generating' })
      .where(eq(generatedAssets.id, assetId));

    const t0 = Date.now();
    await writeTrace(assetId, `scene_generation_${mode}`, 'started', {
      inputJson: JSON.stringify({ sceneIndex: scene.index, mode }),
    });

    try {
      let resultUrl: string;

      if (mode === 'text-to-image') {
        resultUrl = await generateImage(scene.prompt);
      } else if (mode === 'text-to-video') {
        resultUrl = await generateVideo(scene.prompt);
      } else {
        // image-to-video: generate image first if no imageUrl provided
        const imageUrl = scene.imageUrl ?? (await generateImage(scene.prompt));
        resultUrl = await generateVideoFromImage(imageUrl, scene.prompt);
      }

      await db
        .update(generatedAssets)
        .set({ status: 'completed', publicUrl: resultUrl, completedAt: Date.now() })
        .where(eq(generatedAssets.id, assetId));
      await writeTrace(assetId, `scene_generation_${mode}`, 'completed', {
        latencyMs: Date.now() - t0,
        outputJson: JSON.stringify({ publicUrl: resultUrl }),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Generation failed';
      console.error(`[generation] Scene ${scene.index} (${mode}) failed:`, message);

      await db
        .update(generatedAssets)
        .set({ status: 'failed', errorMessage: message })
        .where(eq(generatedAssets.id, assetId));
      await writeTrace(assetId, `scene_generation_${mode}`, 'failed', {
        latencyMs: Date.now() - t0,
        errorMessage: message,
      });
    }
  }
}

async function processTTS(assetId: string, text: string): Promise<void> {
  const t0 = Date.now();
  await writeTrace(assetId, 'tts_generation', 'started', {
    inputJson: JSON.stringify({ textLength: text.length }),
  });
  try {
    const audioBase64 = await synthesizeTTS(text);

    let publicUrl: string | null = null;

    if (audioBase64) {
      const outputDir = path.join(process.cwd(), 'output', 'audio');
      if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

      const fileName = `${assetId}.mp3`;
      const filePath = path.join(outputDir, fileName);
      fs.writeFileSync(filePath, Buffer.from(audioBase64, 'base64'));
      publicUrl = `/output/audio/${fileName}`;
    } else {
      // Mock/no-credentials mode — just mark as completed with no URL
      publicUrl = null;
    }

    await db
      .update(generatedAssets)
      .set({ status: 'completed', publicUrl, completedAt: Date.now() })
      .where(eq(generatedAssets.id, assetId));
    await writeTrace(assetId, 'tts_generation', 'completed', {
      latencyMs: Date.now() - t0,
      outputJson: JSON.stringify({ hasAudio: !!publicUrl }),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'TTS failed';
    await db
      .update(generatedAssets)
      .set({ status: 'failed', errorMessage: message })
      .where(eq(generatedAssets.id, assetId));
    await writeTrace(assetId, 'tts_generation', 'failed', {
      latencyMs: Date.now() - t0,
      errorMessage: message,
    });
  }
}
