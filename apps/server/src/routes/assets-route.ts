import { Hono } from 'hono';
import { db } from 'db';
import { assets } from 'db';
import { and, eq, isNull } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import path from 'path';
import { analyzeImage } from '../lib/image-understanding';
import { buildAssetEmbeddingText, cosineSimilarity, embedText, parseEmbedding } from '../lib/embedding';
import * as metrics from '../lib/metrics';
import { enqueueAssetEmbedding } from 'queue';
import { writeTrace } from '../lib/trace';
import { createLLMClient } from 'agent-core';
import { resolveLLMConfig } from '../lib/llm-config';
import { validateMagicBytes } from '../lib/file-validation';
import { createStorageAdapter } from 'storage';

export const assetsRoute = new Hono();

const uploadStorage = createStorageAdapter('uploads');

const ALLOWED_MIME_PREFIXES = ['image/', 'video/', 'audio/'];
const MAX_FILE_SIZE_BYTES = 500 * 1024 * 1024; // 500 MB

/** Derive file extension from validated MIME type — never trust user filename extension */
const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png':  'png',
  'image/gif':  'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
  'video/mp4':  'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'audio/mpeg': 'mp3',
  'audio/wav':  'wav',
  'audio/ogg':  'ogg',
  'audio/aac':  'aac',
  'audio/flac': 'flac',
};

interface ParsedAssetMetadata {
  description?: string;
  tags?: string[];
  category?: string;
}

function parseMetadata(raw: string): ParsedAssetMetadata {
  try {
    return JSON.parse(raw) as ParsedAssetMetadata;
  } catch {
    return {};
  }
}

function scoreAssetForQuery(
  fileName: string,
  metadataRaw: string,
  query: string,
): number {
  const q = query.trim().toLowerCase();
  if (!q) return 0;

  const meta = parseMetadata(metadataRaw);
  const file = fileName.toLowerCase();
  const description = (meta.description ?? '').toLowerCase();
  const category = (meta.category ?? '').toLowerCase();
  const tags = (meta.tags ?? []).map((tag) => tag.toLowerCase());

  let score = 0;
  if (file.includes(q)) score += 5;
  if (description.includes(q)) score += 4;
  if (category.includes(q)) score += 3;
  if (tags.some((tag) => tag === q)) score += 5;
  if (tags.some((tag) => tag.includes(q))) score += 3;

  return score;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export async function writeAssetEmbedding(asset: {
  id: string;
  fileName: string;
  metadata: string;
}): Promise<void> {
  const meta = parseMetadata(asset.metadata);
  const text = buildAssetEmbeddingText({
    fileName: asset.fileName,
    description: meta.description,
    category: meta.category,
    tags: meta.tags,
  });

  const embedding = await embedText(text);
  await db.update(assets).set({ embedding: JSON.stringify(embedding) }).where(eq(assets.id, asset.id));
}

// GET /api/assets?projectId=xxx
assetsRoute.get('/', async (c) => {
  const projectId = c.req.query('projectId');
  const query = projectId
    ? db.select().from(assets).where(and(eq(assets.projectId, projectId), isNull(assets.deletedAt)))
    : db.select().from(assets).where(isNull(assets.deletedAt));
  const all = await query;
  return c.json({ assets: all });
});

// GET /api/assets/search?projectId=xxx&q=keyword&limit=20
assetsRoute.get('/search', async (c) => {
  const projectId = c.req.query('projectId');
  const q = (c.req.query('q') ?? '').trim();
  const mode = (c.req.query('mode') ?? 'keyword').toLowerCase();
  const limit = Math.min(parseInt(c.req.query('limit') ?? '20', 10), 100);
  const keywordWeight = clamp(parseFloat(c.req.query('keywordWeight') ?? '0.75'), 0, 1);
  const vectorWeight = clamp(parseFloat(c.req.query('vectorWeight') ?? '0.25'), 0, 1);
  const minSimilarity = clamp(parseFloat(c.req.query('minSimilarity') ?? '0'), -1, 1);
  const traceJobId = `asset-search-${randomUUID()}`;
  const t0 = Date.now();

  if (!projectId) return c.json({ error: 'projectId is required' }, 400);
  if (!q) return c.json({ assets: [] });

  metrics.inc('asset_search_requests_total');
  await writeTrace(traceJobId, 'asset_search', 'started', {
    inputJson: JSON.stringify({
      projectId,
      query: q,
      mode,
      limit,
      keywordWeight,
      vectorWeight,
      minSimilarity,
    }),
  });
  try {
    const rows = await db.select().from(assets)
      .where(and(eq(assets.projectId, projectId), isNull(assets.deletedAt)))
      .limit(2000);

    const useHybrid = mode === 'hybrid';
    metrics.inc(useHybrid ? 'asset_search_hybrid_requests' : 'asset_search_keyword_requests');
    const queryEmbedding = useHybrid ? await embedText(q) : [];
    const weightDenominator = keywordWeight + vectorWeight || 1;
    const normalizedKeywordWeight = keywordWeight / weightDenominator;
    const normalizedVectorWeight = vectorWeight / weightDenominator;

    const scored = rows
      .map((row) => {
        const keywordScore = scoreAssetForQuery(row.fileName, row.metadata, q);
        if (!useHybrid) {
          return { row, score: keywordScore, vectorScore: null as number | null, hasEmbedding: false };
        }

        const itemEmbedding = parseEmbedding(row.embedding);
        const vectorScore = itemEmbedding.length > 0 ? cosineSimilarity(queryEmbedding, itemEmbedding) : 0;
        if (itemEmbedding.length > 0 && vectorScore < minSimilarity) {
          return { row, score: 0, vectorScore, hasEmbedding: true };
        }

        // Keyword score and normalized similarity are blended using user-provided weights.
        const normalizedVectorScore = Math.max(0, vectorScore) * 10;
        const hybridScore =
          keywordScore * normalizedKeywordWeight + normalizedVectorScore * normalizedVectorWeight;
        return { row, score: hybridScore, vectorScore, hasEmbedding: itemEmbedding.length > 0 };
      });

    const matched = scored
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score);

    const ranked = matched.slice(0, limit).map((item) => item.row);

    const matchedWithEmbedding = matched.filter((item) => item.hasEmbedding).length;
    const avgVectorScore = matchedWithEmbedding > 0
      ? matched
        .filter((item) => item.vectorScore != null)
        .reduce((acc, item) => acc + (item.vectorScore ?? 0), 0) / matchedWithEmbedding
      : null;

    metrics.inc('asset_search_candidates_total', rows.length);
    metrics.inc('asset_search_matches_total', matched.length);
    metrics.inc('asset_search_returned_total', ranked.length);

    await writeTrace(traceJobId, 'asset_search', 'completed', {
      latencyMs: Date.now() - t0,
      outputJson: JSON.stringify({
        mode: useHybrid ? 'hybrid' : 'keyword',
        totalCandidates: rows.length,
        matchedCount: matched.length,
        returnedCount: ranked.length,
        avgVectorScore,
      }),
    });

    return c.json({
      assets: ranked,
      meta: {
        query: q,
        mode: useHybrid ? 'hybrid' : 'keyword',
        limit,
        keywordWeight: normalizedKeywordWeight,
        vectorWeight: normalizedVectorWeight,
        minSimilarity,
        totalCandidates: rows.length,
        matchedCount: matched.length,
        returnedCount: ranked.length,
        matchedWithEmbedding,
        avgVectorScore,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Asset search failed';
    metrics.inc('asset_search_failed_total');
    await writeTrace(traceJobId, 'asset_search', 'failed', {
      latencyMs: Date.now() - t0,
      errorMessage: message,
    });
    return c.json({ error: message }, 500);
  }
});

// POST /api/assets/:id/embed — trigger (or re-trigger) embedding generation
assetsRoute.post('/:id/embed', async (c) => {
  const id = c.req.param('id');
  const [asset] = await db.select().from(assets).where(eq(assets.id, id));
  if (!asset) return c.json({ error: 'Asset not found' }, 404);

  await writeAssetEmbedding(asset);
  const [updated] = await db.select().from(assets).where(eq(assets.id, id));
  return c.json(updated);
});

// POST /api/assets/embed/backfill?projectId=xxx&limit=200
assetsRoute.post('/embed/backfill', async (c) => {
  const projectId = c.req.query('projectId');
  if (!projectId) return c.json({ error: 'projectId is required' }, 400);

  const limit = Math.min(parseInt(c.req.query('limit') ?? '200', 10), 500);
  const all = await db.select().from(assets).where(eq(assets.projectId, projectId));
  const targets = all.filter((asset) => !asset.embedding).slice(0, limit);

  // Enqueue embedding job for all targets
  await Promise.all(targets.map((asset) => enqueueAssetEmbedding({ assetId: asset.id })));

  return c.json({ queued: targets.length }, 202);
});

// POST /api/assets/upload  (multipart form-data)
assetsRoute.post('/upload', async (c) => {
  const contentType = c.req.header('content-type') ?? '';
  if (!contentType.includes('multipart/form-data')) {
    return c.json({ error: 'Expected multipart/form-data' }, 400);
  }

  const formData = await c.req.formData();
  const file = formData.get('file');
  const projectId = formData.get('projectId') as string | null;

  if (!file || typeof file === 'string') {
    return c.json({ error: 'No file provided' }, 400);
  }
  if (!projectId) {
    return c.json({ error: 'projectId is required' }, 400);
  }

  const blob = file as File;
  const mimeType = blob.type || 'application/octet-stream';

  if (!ALLOWED_MIME_PREFIXES.some((prefix) => mimeType.startsWith(prefix))) {
    return c.json({ error: 'Unsupported file type. Only image, video, and audio files are allowed.' }, 400);
  }
  if (blob.size > MAX_FILE_SIZE_BYTES) {
    return c.json({ error: 'File too large. Maximum allowed size is 500 MB.' }, 413);
  }

  const ext = MIME_TO_EXT[mimeType] ?? 'bin';
  const fileName = `${randomUUID()}.${ext}`;

  // Write file to disk asynchronously — avoids blocking the event loop
  const arrayBuffer = await blob.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  // Validate magic bytes to prevent MIME type spoofing
  const validation = validateMagicBytes(buffer, mimeType);
  if (!validation.valid) {
    return c.json({
      error: `File content does not match claimed MIME type. Claimed: ${validation.claimedType}, detected: ${validation.detectedType ?? 'unknown'}`,
    }, 400);
  }

  const publicUrl = await uploadStorage.upload(fileName, buffer, mimeType);
  const filePath = fileName; // storage key used for future deletion

  const id = randomUUID();
  const now = Date.now();

  await db.insert(assets).values({
    id,
    projectId,
    fileName: path.basename(blob.name),   // strip any path traversal from the original name
    mimeType,
    filePath,
    publicUrl,
    fileSize: blob.size,
    metadata: JSON.stringify({}),
    createdAt: now,
  });

  const [asset] = await db.select().from(assets).where(eq(assets.id, id));

  // Trigger async image understanding — non-blocking, enriches metadata in background
  if (mimeType.startsWith('image/')) {
    const serverPort = process.env.PORT ?? '3001';
    const absoluteUrl = `http://localhost:${serverPort}${publicUrl}`;
    analyzeImage(absoluteUrl)
      .then(async (result) => {
        await db.update(assets).set({ metadata: JSON.stringify(result) }).where(eq(assets.id, id));
        const [latest] = await db.select().from(assets).where(eq(assets.id, id));
        if (latest) {
          await writeAssetEmbedding(latest);
        }
      })
      .catch((err) => { console.warn('[Assets] Image analysis failed (best-effort):', err instanceof Error ? err.message : err); });
  } else {
    // Non-image assets still get deterministic embeddings for retrieval.
    await enqueueAssetEmbedding({ assetId: id });
  }

  return c.json(asset, 201);
});

// POST /api/assets/:id/analyze — trigger (or re-trigger) image understanding
assetsRoute.post('/:id/analyze', async (c) => {
  const id = c.req.param('id');
  const [asset] = await db.select().from(assets).where(eq(assets.id, id));
  if (!asset) return c.json({ error: 'Asset not found' }, 404);
  if (!asset.mimeType.startsWith('image/')) {
    return c.json({ error: 'Only image assets can be analyzed' }, 400);
  }

  const serverPort = process.env.PORT ?? '3001';
  const absoluteUrl = `http://localhost:${serverPort}${asset.publicUrl}`;
  const result = await analyzeImage(absoluteUrl);
  await db.update(assets).set({ metadata: JSON.stringify(result) }).where(eq(assets.id, id));
  const [latest] = await db.select().from(assets).where(eq(assets.id, id));
  if (latest) {
    await writeAssetEmbedding(latest);
  }

  const [updated] = await db.select().from(assets).where(eq(assets.id, id));
  return c.json(updated);
});

// POST /api/assets/:id/slice — multi-granularity LLM-based analysis (works for any asset type)
assetsRoute.post('/:id/slice', async (c) => {
  const id = c.req.param('id');
  const [asset] = await db.select().from(assets).where(eq(assets.id, id));
  if (!asset) return c.json({ error: 'Asset not found' }, 404);

  const existingMeta = parseMetadata(asset.metadata ?? '{}');
  const isVideo = asset.mimeType.startsWith('video/');
  const isAudio = asset.mimeType.startsWith('audio/');
  const assetType = isVideo ? 'video' : isAudio ? 'audio' : 'image';
  const sliceCount = isVideo ? 4 : isAudio ? 3 : 1;
  const estimatedDuration = isVideo ? '15 seconds' : isAudio ? '30 seconds' : '1 frame';

  const cfg = resolveLLMConfig({ maxTokens: 1400, temperature: 0.4 });
  const llm = createLLMClient({
    provider: cfg.provider,
    apiKey: cfg.apiKey ?? '',
    modelName: cfg.modelName,
    baseUrl: cfg.baseUrl,
    maxTokens: cfg.maxTokens ?? 1400,
    temperature: cfg.temperature ?? 0.4,
  });

  const systemPrompt = `You are an e-commerce video asset analyst. Perform multi-granularity structural analysis and return ONLY valid JSON with this exact shape:
{
  "productDimension": {
    "theme": "string",
    "category": "string",
    "productAttributes": ["string"]
  },
  "videoDimension": {
    "summary": "string",
    "mood": "string",
    "style": "string",
    "suggestedUseCases": ["string"]
  },
  "slices": [
    {
      "sliceIndex": 0,
      "startSec": 0,
      "endSec": 3,
      "description": "string",
      "tags": ["string"],
      "keyObjects": ["string"]
    }
  ]
}`;

  const userContent = `Analyze this e-commerce ${assetType} asset:
File: ${asset.fileName}
MIME type: ${asset.mimeType}
Estimated duration: ${estimatedDuration}
Existing tags: ${existingMeta.tags?.join(', ') ?? 'none'}
Existing description: ${existingMeta.description ?? 'none'}
Generate ${sliceCount} time-based slice(s) for structural segmentation.`;

  type SliceShape = { sliceIndex: number; startSec: number; endSec: number; description: string; tags: string[]; keyObjects: string[] };
  type AnalysisShape = {
    productDimension?: { theme?: string; category?: string; productAttributes?: string[] };
    videoDimension?: { summary?: string; mood?: string; style?: string; suggestedUseCases?: string[] };
    slices?: SliceShape[];
  };

  let analysis: AnalysisShape = {};
  try {
    const resp = await llm.complete({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userContent },
      ],
      responseFormat: 'json_object',
    });
    analysis = JSON.parse(resp.content) as AnalysisShape;
  } catch { /* fallback: empty analysis */ }

  const updatedMeta = {
    ...existingMeta,
    productDimension: analysis.productDimension ?? {},
    videoDimension: analysis.videoDimension ?? {},
    slices: analysis.slices ?? [],
    slicedAt: Date.now(),
  };

  await db.update(assets).set({ metadata: JSON.stringify(updatedMeta) }).where(eq(assets.id, id));
  metrics.inc('asset_slice_analysis_total');

  const [updated] = await db.select().from(assets).where(eq(assets.id, id));
  return c.json(updated);
});

// DELETE /api/assets/:id — soft-delete (marks deletedAt, keeps file for audit)
assetsRoute.delete('/:id', async (c) => {
  const id = c.req.param('id');
  const [asset] = await db.select().from(assets).where(and(eq(assets.id, id), isNull(assets.deletedAt)));
  if (!asset) return c.json({ error: 'Asset not found' }, 404);

  // Best-effort deletion from storage (local disk or S3)
  if (asset.filePath) {
    uploadStorage.delete(asset.filePath).catch(() => {});
  }

  await db.update(assets).set({ deletedAt: Date.now() } as never).where(eq(assets.id, id));
  return c.json({ ok: true });
});
