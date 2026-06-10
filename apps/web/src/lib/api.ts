/**
 * Client-side API module — typed wrappers over the Hono REST API (apps/server).
 */

import type { StoryboardGenerationOutput } from 'agent-core/client';
import type { SceneComposition } from 'shared';

export const API_BASE =
  (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_API_URL) ||
  'http://localhost:3001';

// ── Auth token injection ──────────────────────────────────────

let _accessToken: string | null = null;

/**
 * Optional callback to refresh the access token on 401.
 * Registered by auth-client after login to avoid a circular import.
 */
let _refreshTokenFn: (() => Promise<string | null>) | null = null;

export function setAccessToken(token: string | null): void {
  _accessToken = token;
}

export function getAccessToken(): string | null {
  return _accessToken;
}

/**
 * Register a function that obtains a fresh access token.
 * Wire this up in auth-client after login so apiFetch can transparently
 * retry 401 responses without a circular module dependency.
 */
export function setRefreshTokenCallback(fn: (() => Promise<string | null>) | null): void {
  _refreshTokenFn = fn;
}

async function apiFetch(
  url: string,
  options?: RequestInit,
): Promise<Response> {
  const buildHeaders = (token: string | null) => {
    const h = new Headers(options?.headers);
    if (token) h.set('Authorization', `Bearer ${token}`);
    if (!h.has('Content-Type') && !(options?.body instanceof FormData)) {
      h.set('Content-Type', 'application/json');
    }
    return h;
  };

  let res = await fetch(url, { ...options, headers: buildHeaders(_accessToken) });

  // Transparent token refresh on 401
  if (res.status === 401 && _refreshTokenFn) {
    const newToken = await _refreshTokenFn().catch(() => null);
    if (newToken) {
      setAccessToken(newToken);
      res = await fetch(url, { ...options, headers: buildHeaders(newToken) });
    }
  }

  return res;
}

// ── Asset types ───────────────────────────────────────────────

export interface AssetMetadata {
  description?: string;
  tags?: string[];
  category?: string;
  colors?: string[];
  objects?: string[];
  mood?: string;
  // Multi-granularity slice analysis fields
  productDimension?: {
    theme?: string;
    category?: string;
    productAttributes?: string[];
  };
  videoDimension?: {
    summary?: string;
    mood?: string;
    style?: string;
    suggestedUseCases?: string[];
  };
  slices?: Array<{
    sliceIndex: number;
    startSec: number;
    endSec: number;
    description: string;
    tags: string[];
    keyObjects: string[];
  }>;
  slicedAt?: number;
}

export interface ServerAsset {
  id: string;
  projectId: string;
  fileName: string;
  mimeType: string;
  filePath: string;
  publicUrl: string;
  fileSize: number;
  /** JSON-encoded AssetMetadata */
  metadata: string;
  embedding: string | null;
  createdAt: number;
}

export interface AssetSearchMeta {
  query: string;
  mode: 'keyword' | 'hybrid';
  limit: number;
  keywordWeight: number;
  vectorWeight: number;
  minSimilarity: number;
  totalCandidates: number;
  matchedCount: number;
  returnedCount: number;
  matchedWithEmbedding: number;
  avgVectorScore: number | null;
}

export interface AssetSearchResult {
  assets: ServerAsset[];
  meta: AssetSearchMeta;
}

export function parseMetadata(raw: string): AssetMetadata {
  try {
    return JSON.parse(raw) as AssetMetadata;
  } catch {
    return {};
  }
}

// ── Project types ─────────────────────────────────────────────

export interface ServerProject {
  id: string;
  name: string;
  productTitle: string;
  productUrl: string;
  productCategory: string;
  createdAt: number;
  updatedAt: number;
}

// ── Assets API ────────────────────────────────────────────────

export const assetsApi = {
  async list(projectId?: string): Promise<ServerAsset[]> {
    const qs = projectId ? `?projectId=${encodeURIComponent(projectId)}` : '';
    const res = await apiFetch(`${API_BASE}/api/assets${qs}`);
    if (!res.ok) throw new Error(`List assets failed: ${res.status}`);
    const data = (await res.json()) as { assets: ServerAsset[] };
    return data.assets ?? [];
  },

  async upload(file: File, projectId: string): Promise<ServerAsset> {
    const form = new FormData();
    form.append('file', file);
    form.append('projectId', projectId);
    const res = await apiFetch(`${API_BASE}/api/assets/upload`, {
      method: 'POST',
      body: form,
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Upload failed (${res.status}): ${text}`);
    }
    return res.json() as Promise<ServerAsset>;
  },

  async analyze(id: string): Promise<ServerAsset> {
    const res = await apiFetch(`${API_BASE}/api/assets/${id}/analyze`, { method: 'POST' });
    if (!res.ok) throw new Error(`Analyze failed: ${res.status}`);
    return res.json() as Promise<ServerAsset>;
  },

  async remove(id: string): Promise<void> {
    const res = await apiFetch(`${API_BASE}/api/assets/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(`Delete failed: ${res.status}`);
  },

  async search(
    projectId: string,
    query: string,
    limit = 20,
    mode: 'keyword' | 'hybrid' = 'keyword',
    options?: {
      keywordWeight?: number;
      vectorWeight?: number;
      minSimilarity?: number;
    },
  ): Promise<AssetSearchResult> {
    const params = new URLSearchParams({
      projectId,
      q: query,
      limit: String(limit),
      mode,
    });
    if (options?.keywordWeight != null) {
      params.set('keywordWeight', String(options.keywordWeight));
    }
    if (options?.vectorWeight != null) {
      params.set('vectorWeight', String(options.vectorWeight));
    }
    if (options?.minSimilarity != null) {
      params.set('minSimilarity', String(options.minSimilarity));
    }
    const res = await apiFetch(`${API_BASE}/api/assets/search?${params.toString()}`);
    if (!res.ok) throw new Error(`Search assets failed: ${res.status}`);
    const data = (await res.json()) as AssetSearchResult;
    const fallbackMeta: AssetSearchMeta = {
      query,
      mode,
      limit,
      keywordWeight: options?.keywordWeight ?? 0.75,
      vectorWeight: options?.vectorWeight ?? 0.25,
      minSimilarity: options?.minSimilarity ?? 0,
      totalCandidates: 0,
      matchedCount: 0,
      returnedCount: 0,
      matchedWithEmbedding: 0,
      avgVectorScore: null,
    };
    return {
      assets: data.assets ?? [],
      meta: data.meta ?? fallbackMeta,
    };
  },

  async embed(id: string): Promise<ServerAsset> {
    const res = await apiFetch(`${API_BASE}/api/assets/${id}/embed`, { method: 'POST' });
    if (!res.ok) throw new Error(`Embed failed: ${res.status}`);
    return res.json() as Promise<ServerAsset>;
  },

  async backfillEmbeddings(projectId: string, limit = 200): Promise<{ queued: number }> {
    const params = new URLSearchParams({ projectId, limit: String(limit) });
    const res = await apiFetch(`${API_BASE}/api/assets/embed/backfill?${params.toString()}`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error(`Embedding backfill failed: ${res.status}`);
    return res.json() as Promise<{ queued: number }>;
  },

  async sliceAnalyze(id: string): Promise<ServerAsset> {
    const res = await apiFetch(`${API_BASE}/api/assets/${id}/slice`, { method: 'POST' });
    if (!res.ok) throw new Error(`Slice analysis failed: ${res.status}`);
    return res.json() as Promise<ServerAsset>;
  },
};

// ── Asset Slice Analysis types ────────────────────────────────

export interface AssetSlice {
  sliceIndex: number;
  startSec: number;
  endSec: number;
  description: string;
  tags: string[];
  keyObjects: string[];
}

export interface AssetProductDimension {
  theme: string;
  category: string;
  productAttributes: string[];
}

export interface AssetVideoDimension {
  summary: string;
  mood: string;
  style: string;
  suggestedUseCases: string[];
}

// ── Script types ──────────────────────────────────────────────

export interface ServerScript {
  id: string;
  projectId: string;
  prompt: string;
  productTitle: string;
  productCategory: string;
  tone: string;
  targetAudience: string;
  durationTarget: number;
  stylePreset: string;
  scriptJson: string | null;
  storyboardJson: string | null;
  compositionsJson: string | null;
  status: 'pending' | 'generating' | 'completed' | 'failed';
  errorMessage: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface SceneRegenerateResult {
  id: string;
  sceneIndex: number;
  regenerationMode: 'full' | 'visual-only';
  scene: StoryboardGenerationOutput['scenes'][number];
  composition: SceneComposition;
  storyboard: StoryboardGenerationOutput;
  compositions: SceneComposition[];
}

export interface SceneInsertResult {
  id: string;
  insertedSceneIndex: number;
  storyboard: StoryboardGenerationOutput;
  compositions: SceneComposition[];
}

export interface SceneRemoveResult {
  id: string;
  removedSceneIndex: number;
  nextActiveSceneIndex: number;
  storyboard: StoryboardGenerationOutput;
  compositions: SceneComposition[];
}

export interface SceneMoveResult {
  id: string;
  fromSceneIndex: number;
  toSceneIndex: number;
  storyboard: StoryboardGenerationOutput;
  compositions: SceneComposition[];
}

export interface StoryboardReplaceResult {
  id: string;
  storyboard: StoryboardGenerationOutput;
  compositions: SceneComposition[];
}

export interface FeedbackAnalysis {
  painPoints: string[];
  highlights: string[];
  wishes: string[];
  themes: string[];
  overallSentiment: 'positive' | 'negative' | 'neutral' | 'mixed';
  iterationGuidance: string;
}

export interface FeedbackIterationResult {
  scriptId: string;
  status: string;
  analysis: FeedbackAnalysis;
}

export interface RestylerResult {
  scriptId: string;
  style: string;
  scenesRestyled: number;
  storyboard: { scenes: Array<{ index: number; promptText: string; [key: string]: unknown }> };
}

export const scriptsApi = {
  async generate(params: {
    projectId: string;
    prompt: string;
    productTitle?: string;
    productCategory?: string;
    tone?: string;
    targetAudience?: string;
    durationTarget?: number;
    stylePreset?: string;
  }): Promise<{ id: string; status: string }> {
    const res = await apiFetch(`${API_BASE}/api/scripts/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) throw new Error(`Script generate failed: ${res.status}`);
    return res.json() as Promise<{ id: string; status: string }>;
  },

  async get(id: string): Promise<ServerScript> {
    const res = await apiFetch(`${API_BASE}/api/scripts/${id}`);
    if (!res.ok) throw new Error(`Script get failed: ${res.status}`);
    return res.json() as Promise<ServerScript>;
  },

  async list(projectId?: string): Promise<ServerScript[]> {
    const qs = projectId ? `?projectId=${encodeURIComponent(projectId)}` : '';
    const res = await apiFetch(`${API_BASE}/api/scripts${qs}`);
    if (!res.ok) return [];
    const data = (await res.json()) as { scripts: ServerScript[] };
    return data.scripts ?? [];
  },

  async regenerate(
    id: string,
    params: Partial<{
      prompt: string;
      productTitle: string;
      productCategory: string;
      tone: string;
      targetAudience: string;
      durationTarget: number;
      stylePreset: string;
    }> = {},
  ): Promise<{ id: string; status: string }> {
    const res = await apiFetch(`${API_BASE}/api/scripts/${encodeURIComponent(id)}/regenerate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) throw new Error(`Script regenerate failed: ${res.status}`);
    return res.json() as Promise<{ id: string; status: string }>;
  },

  async regenerateScene(
    id: string,
    params: {
      sceneIndex: number;
      patch?: Partial<StoryboardGenerationOutput['scenes'][number]>;
      stylePreset?: string;
      regenerationMode?: 'full' | 'visual-only';
    },
  ): Promise<SceneRegenerateResult> {
    const res = await apiFetch(`${API_BASE}/api/scripts/${encodeURIComponent(id)}/regenerate-scene`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) throw new Error(`Scene regenerate failed: ${res.status}`);
    return res.json() as Promise<SceneRegenerateResult>;
  },

  async insertScene(
    id: string,
    params: {
      afterSceneIndex: number;
      patch?: Partial<StoryboardGenerationOutput['scenes'][number]>;
      stylePreset?: string;
    },
  ): Promise<SceneInsertResult> {
    const res = await apiFetch(`${API_BASE}/api/scripts/${encodeURIComponent(id)}/insert-scene`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) throw new Error(`Insert scene failed: ${res.status}`);
    return res.json() as Promise<SceneInsertResult>;
  },

  async removeScene(
    id: string,
    params: {
      sceneIndex: number;
      stylePreset?: string;
    },
  ): Promise<SceneRemoveResult> {
    const res = await apiFetch(`${API_BASE}/api/scripts/${encodeURIComponent(id)}/remove-scene`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) throw new Error(`Remove scene failed: ${res.status}`);
    return res.json() as Promise<SceneRemoveResult>;
  },

  async moveScene(
    id: string,
    params: {
      fromSceneIndex: number;
      toSceneIndex: number;
      stylePreset?: string;
    },
  ): Promise<SceneMoveResult> {
    const res = await apiFetch(`${API_BASE}/api/scripts/${encodeURIComponent(id)}/move-scene`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) throw new Error(`Move scene failed: ${res.status}`);
    return res.json() as Promise<SceneMoveResult>;
  },

  async replaceStoryboard(
    id: string,
    params: {
      storyboard: StoryboardGenerationOutput;
      stylePreset?: string;
    },
  ): Promise<StoryboardReplaceResult> {
    const res = await apiFetch(`${API_BASE}/api/scripts/${encodeURIComponent(id)}/replace-storyboard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) throw new Error(`Replace storyboard failed: ${res.status}`);
    return res.json() as Promise<StoryboardReplaceResult>;
  },

  async iterateFromFeedback(
    id: string,
    params: {
      feedbackItems: string[];
      feedbackType?: 'comments' | 'reviews' | 'danmu' | 'mixed';
    },
  ): Promise<FeedbackIterationResult> {
    const res = await apiFetch(
      `${API_BASE}/api/scripts/${encodeURIComponent(id)}/iterate-from-feedback`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      },
    );
    if (!res.ok) {
      const body = await res.json().catch(() => ({ error: res.statusText })) as { error?: string };
      throw new Error(body.error ?? `iterate-from-feedback failed: ${res.status}`);
    }
    return res.json() as Promise<FeedbackIterationResult>;
  },

  async restyle(
    id: string,
    params: { style: string; sceneIndexes?: number[] },
  ): Promise<RestylerResult> {
    const res = await apiFetch(
      `${API_BASE}/api/scripts/${encodeURIComponent(id)}/restyle`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      },
    );
    if (!res.ok) {
      const body = await res.json().catch(() => ({ error: res.statusText })) as { error?: string };
      throw new Error(body.error ?? `restyle failed: ${res.status}`);
    }
    return res.json() as Promise<RestylerResult>;
  },
};

// ── Projects API ──────────────────────────────────────────────

export const projectsApi = {
  async list(): Promise<ServerProject[]> {
    try {
      const res = await apiFetch(`${API_BASE}/api/projects`);
      if (!res.ok) return [];
      const data = (await res.json()) as { projects: ServerProject[] };
      return data.projects ?? [];
    } catch {
      return [];
    }
  },

  async create(name: string): Promise<ServerProject> {
    const res = await apiFetch(`${API_BASE}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) throw new Error(`Create project failed: ${res.status}`);
    return res.json() as Promise<ServerProject>;
  },

  /** Get the first existing project's id, or create one if none exist. */
  async getOrCreateId(name = 'My Project'): Promise<string> {
    const list = await projectsApi.list();
    if (list.length > 0) return list[0]!.id;
    const project = await projectsApi.create(name);
    return project.id;
  },
};

// ── Generation types ──────────────────────────────────────────

export type GenerationMode = 'text-to-image' | 'text-to-video' | 'image-to-video';

export interface ServerGeneratedAsset {
  id: string;
  scriptId: string;
  sceneIndex: number;
  type: 'image' | 'video' | 'audio';
  volcengineJobId: string | null;
  localPath: string | null;
  publicUrl: string | null;
  generationPrompt: string;
  status: 'pending' | 'generating' | 'completed' | 'failed';
  errorMessage: string | null;
  createdAt: number;
  completedAt: number | null;
}

// ── Generation API ────────────────────────────────────────────

export const generationApi = {
  async generateScenes(params: {
    scriptId: string;
    scenes: Array<{ index: number; prompt: string; imageUrl?: string }>;
    mode: GenerationMode;
  }): Promise<{ batchId: string; count: number; assetIds: string[] }> {
    const res = await apiFetch(`${API_BASE}/api/generate/scenes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) throw new Error(`generateScenes failed: ${res.status}`);
    return res.json() as Promise<{ batchId: string; count: number; assetIds: string[] }>;
  },

  async generateTTS(scriptId: string, text: string): Promise<{ id: string; status: string }> {
    const res = await apiFetch(`${API_BASE}/api/generate/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scriptId, text }),
    });
    if (!res.ok) throw new Error(`generateTTS failed: ${res.status}`);
    return res.json() as Promise<{ id: string; status: string }>;
  },

  async getSceneAssets(scriptId: string): Promise<ServerGeneratedAsset[]> {
    const res = await fetch(
      `${API_BASE}/api/generate/scene-assets?scriptId=${encodeURIComponent(scriptId)}`,
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { assets: ServerGeneratedAsset[] };
    return data.assets ?? [];
  },

  /** Re-trigger generation for a single failed asset. */
  async retryAsset(
    assetId: string,
    mode?: GenerationMode,
  ): Promise<{ id: string; status: string }> {
    const res = await apiFetch(`${API_BASE}/api/generate/retry/${encodeURIComponent(assetId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode }),
    });
    if (!res.ok) throw new Error(`retryAsset failed: ${res.status}`);
    return res.json() as Promise<{ id: string; status: string }>;
  },
};

// ── Render Job types ──────────────────────────────────────────

export interface ServerRenderJob {
  id: string;
  projectId: string;
  scriptId: string | null;
  compositionJson: string;
  outputFormat: string;
  outputResolution: string;
  outputPath: string | null;
  publicUrl: string | null;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  currentFrame: number;
  totalFrames: number;
  errorMessage: string | null;
  retryCount: number;
  createdAt: number;
  startedAt: number | null;
  completedAt: number | null;
}

// ── Render API ────────────────────────────────────────────────

export const renderApi = {
  async startRender(params: {
    projectId: string;
    composition: unknown;
    scriptId?: string;
    outputFormat?: string;
    outputResolution?: string;
  }): Promise<{ id: string; status: string }> {
    const res = await apiFetch(`${API_BASE}/api/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) throw new Error(`startRender failed: ${res.status}`);
    return res.json() as Promise<{ id: string; status: string }>;
  },

  async getJob(jobId: string): Promise<ServerRenderJob> {
    const res = await apiFetch(`${API_BASE}/api/render/${encodeURIComponent(jobId)}`);
    if (!res.ok) throw new Error(`getJob failed: ${res.status}`);
    return res.json() as Promise<ServerRenderJob>;
  },

  async startPartialRender(params: {
    projectId: string;
    composition: unknown;
    scriptId?: string;
    outputFormat?: string;
    outputResolution?: string;
    sceneIndex?: number;
    frameRange?: { startFrame: number; endFrame: number };
  }): Promise<{ id: string; status: string; mode: 'partial' }> {
    const res = await apiFetch(`${API_BASE}/api/render/partial`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) throw new Error(`startPartialRender failed: ${res.status}`);
    return res.json() as Promise<{ id: string; status: string; mode: 'partial' }>;
  },

  /** Returns an EventSource for SSE render progress. Caller is responsible for closing it. */
  streamProgress(jobId: string): EventSource {
    return new EventSource(`${API_BASE}/api/render/${encodeURIComponent(jobId)}/stream`);
  },

  /** List recent render jobs. */
  async listJobs(limit = 20): Promise<ServerRenderJob[]> {
    try {
      const res = await apiFetch(`${API_BASE}/api/render?limit=${limit}`);
      if (!res.ok) return [];
      const data = (await res.json()) as { jobs: ServerRenderJob[] };
      return data.jobs ?? [];
    } catch {
      return [];
    }
  },

  /** Re-run a failed/stuck render job using its stored composition. */
  async retryJob(jobId: string): Promise<{ id: string; status: string; retryCount: number }> {
    const res = await apiFetch(`${API_BASE}/api/render/${encodeURIComponent(jobId)}/retry`, {
      method: 'POST',
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({ error: res.statusText })) as { error?: string };
      throw new Error(body.error ?? `retryJob failed: ${res.status}`);
    }
    return res.json() as Promise<{ id: string; status: string; retryCount: number }>;
  },
};

// ── Trace types ───────────────────────────────────────────────

export interface JobTrace {
  id: string;
  jobId: string;
  step: string;
  status: 'started' | 'completed' | 'failed';
  inputJson: string | null;
  outputJson: string | null;
  errorMessage: string | null;
  latencyMs: number | null;
  createdAt: number;
}

export interface AssetSearchSummary {
  windowHours: number;
  totalSearchCompleted: number;
  totalSearchFailed: number;
  modeBreakdown: {
    keyword: number;
    hybrid: number;
  };
  topQueries: Array<{
    query: string;
    count: number;
    avgReturned: number;
  }>;
  failureReasons: Array<{
    reason: string;
    count: number;
  }>;
}

// ── Trace API ─────────────────────────────────────────────────

export const traceApi = {
  async getTraces(jobId: string): Promise<JobTrace[]> {
    try {
      const res = await fetch(
        `${API_BASE}/api/traces?jobId=${encodeURIComponent(jobId)}`,
      );
      if (!res.ok) return [];
      const data = (await res.json()) as { traces: JobTrace[] };
      return data.traces ?? [];
    } catch {
      return [];
    }
  },

  async getRecent(): Promise<JobTrace[]> {
    try {
      const res = await apiFetch(`${API_BASE}/api/traces/recent`);
      if (!res.ok) return [];
      const data = (await res.json()) as { traces: JobTrace[] };
      return data.traces ?? [];
    } catch {
      return [];
    }
  },

  async getSearchSummary(hours = 24, topN = 5): Promise<AssetSearchSummary | null> {
    try {
      const params = new URLSearchParams({
        hours: String(hours),
        topN: String(topN),
      });
      const res = await apiFetch(`${API_BASE}/api/traces/search-summary?${params.toString()}`);
      if (!res.ok) return null;
      return res.json() as Promise<AssetSearchSummary>;
    } catch {
      return null;
    }
  },
};

// ── A/B Compare API ───────────────────────────────────────────

export interface ABCompareResult {
  variantA: { id: string; stylePreset: string };
  variantB: { id: string; stylePreset: string };
}

export const abApi = {
  async compare(params: {
    projectId: string;
    prompt: string;
    productTitle?: string;
    productCategory?: string;
    tone?: string;
    targetAudience?: string;
    durationTarget?: number;
    stylePresetA?: string;
    stylePresetB?: string;
  }): Promise<ABCompareResult> {
    const res = await apiFetch(`${API_BASE}/api/scripts/compare`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) throw new Error(`compare failed: ${res.status}`);
    return res.json() as Promise<ABCompareResult>;
  },
};

// ── Review API ────────────────────────────────────────────────

export interface ReviewResult {
  passed: boolean;
  issues: string[];
  reviewedAt: number;
}

export const reviewApi = {
  async review(scriptId: string): Promise<ReviewResult> {
    const res = await apiFetch(`${API_BASE}/api/scripts/${encodeURIComponent(scriptId)}/review`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error(`review failed: ${res.status}`);
    return res.json() as Promise<ReviewResult>;
  },
};

// ── Health / Observability API ────────────────────────────────

export interface ServerMetrics {
  uptimeMs: number;
  startedAt: number;
  counters: Record<string, number>;
}

export const healthApi = {
  async metrics(): Promise<ServerMetrics | null> {
    try {
      const res = await apiFetch(`${API_BASE}/api/health/metrics`);
      if (!res.ok) return null;
      return res.json() as Promise<ServerMetrics>;
    } catch {
      return null;
    }
  },
};

// ── Viral DNA API (\u7206\u6b3e\u89c6\u9891 DNA \u63d0\u53d6\u4e0e\u6a21\u677f\u5e93) ──────────────────────────────────

export interface ViralTemplateRow {
  id: string;
  title: string;
  category: string;
  sourceDescription: string;
  sourceUrl: string | null;
  hookType: string;
  /** JSON: string[] */
  sellingPoints: string;
  /** JSON: string[] */
  cameraMotions: string;
  style: string;
  narrationPattern: string;
  /** JSON: Array<{ description: string; durationEstimate: number }> */
  sceneBreakdown: string;
  estimatedDuration: number;
  createdAt: number;
}

// ── Attribution types ─────────────────────────────────────

export type AttributionEventType = 'template_applied' | 'iteration_applied' | 'render_completed';

export interface AttributionFactors {
  hookType?: string;
  style?: string;
  narrationPattern?: string;
  feedbackType?: string;
  sentiment?: string;
  category?: string;
  sellingPointCount?: number;
  painPointCount?: number;
  wishCount?: number;
}

export interface AttributionDimensionValue {
  value: string;
  total: number;
  byEvent: Record<string, number>;
}

export interface AttributionDimension {
  key: string;
  values: AttributionDimensionValue[];
}

export interface AttributionSummary {
  dimensions: AttributionDimension[];
  totalEvents: number;
  lastUpdatedAt: number | null;
  windowDays: number;
}

// ── Compliance Review types (合规审核) ──────────────────────────

export type ComplianceCategory =
  | 'exaggerated_claim'
  | 'prohibited_term'
  | 'platform_policy'
  | 'ip_risk'
  | 'missing_disclaimer';

export type ComplianceSeverity = 'info' | 'warning' | 'error';

export interface ComplianceIssue {
  category: ComplianceCategory;
  severity: ComplianceSeverity;
  field: string;
  description: string;
  suggestion: string;
}

export interface ComplianceReviewResult {
  reviewId: string;
  scriptId: string;
  status: 'checking' | 'passed' | 'flagged' | 'blocked';
  issues: ComplianceIssue[];
  categoryLabels: Record<ComplianceCategory, string>;
  checkedAt: number | null;
  createdAt?: number;
}

export const complianceApi = {
  async checkScript(scriptId: string, scriptContent: string): Promise<ComplianceReviewResult> {
    const res = await apiFetch(`${API_BASE}/api/compliance/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scriptId, scriptContent }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({ error: res.statusText })) as { error?: string };
      throw new Error(body.error ?? `compliance check failed: ${res.status}`);
    }
    return res.json() as Promise<ComplianceReviewResult>;
  },

  async getReview(scriptId: string): Promise<ComplianceReviewResult> {
    const res = await apiFetch(`${API_BASE}/api/compliance/${encodeURIComponent(scriptId)}`);
    if (!res.ok) throw new Error(`getReview failed: ${res.status}`);
    return res.json() as Promise<ComplianceReviewResult>;
  },
};

// ── Cold-Start Bundle types ───────────────────────────────────

export interface ColdStartVariant {
  scriptId: string;
  hookType: string;
  style: string;
  tone: string;
  promptFocus: string;
  creativeAngle: string;
  status: 'pending' | 'generating' | 'completed' | 'failed';
}

export interface ColdStartBundleResult {
  bundleId: string;
  campaignGoal: string;
  productTitle: string;
  productCategory: string;
  targetAudience: string;
  variants: ColdStartVariant[];
  status: 'generating' | 'ready' | 'partial';
  createdAt: number;
}

// ── TTS types (配音合成) ──────────────────────────────────────

export interface TtsScene {
  index: number;
  text: string;
  audioUrl: string;
  durationMs: number;
  durationInFrames: number;
  status: 'completed' | 'failed';
}

export interface TtsJobResult {
  jobId: string;
  scriptId: string;
  voiceType: string;
  speedRatio: number;
  status: 'pending' | 'synthesizing' | 'completed' | 'failed';
  scenes: TtsScene[];
  srtContent: string;
  createdAt: number;
  completedAt: number | null;
}

export const VOICE_OPTIONS = [
  { value: 'zh_female_shuangkuaisisi', label: '爽快思思', lang: 'zh' },
  { value: 'zh_male_xiaoming',         label: '小明',     lang: 'zh' },
  { value: 'zh_female_xiaomei',        label: '小美',     lang: 'zh' },
  { value: 'zh_male_jingqiang',        label: '京腔',     lang: 'zh' },
  { value: 'en_female_sarah',          label: 'Sarah',    lang: 'en' },
  { value: 'en_male_adam',             label: 'Adam',     lang: 'en' },
  { value: 'en_female_emily',          label: 'Emily',    lang: 'en' },
  { value: 'en_male_ryan',             label: 'Ryan',     lang: 'en' },
  { value: 'ja_female_yuki',           label: '雪 (Yuki)', lang: 'ja' },
  { value: 'ja_male_kenji',            label: '健二 (Kenji)', lang: 'ja' },
  { value: 'ko_female_yuna',           label: '유나 (Yuna)', lang: 'ko' },
  { value: 'ko_male_junho',            label: '준호 (Junho)', lang: 'ko' },
] as const;

export type VoiceOptionValue = (typeof VOICE_OPTIONS)[number]['value'];
export type VoiceLanguage = (typeof VOICE_OPTIONS)[number]['lang'];

export const VOICE_LANGUAGES = [
  { value: 'zh' as const, label: '🇨🇳 中文' },
  { value: 'en' as const, label: '🇺🇸 English' },
  { value: 'ja' as const, label: '🇯🇵 日本語' },
  { value: 'ko' as const, label: '🇰🇷 한국어' },
];

// ── BGM types (配乐选配) ──────────────────────────────────────

export type BgmMood = 'energetic' | 'calm' | 'emotional' | 'professional' | 'playful' | 'cinematic';

export interface BgmTrack {
  id: string;
  title: string;
  artist: string;
  mood: BgmMood;
  genre: string;
  bpm: number;
  durationSec: number;
  tags: string[];
  compatibleStyles: string[];
  compatibleTones: string[];
  previewUrl: string;
}

export interface BgmAssignmentResult {
  scriptId: string;
  trackId: string;
  track: BgmTrack | null;
  volume: number;
  fadeIn: number;
  fadeOut: number;
  updatedAt: number;
}

export const BGM_MOOD_LABELS: Record<BgmMood, string> = {
  energetic:    '活力',
  calm:         '舒缓',
  emotional:    '情感',
  professional: '专业',
  playful:      '趣味',
  cinematic:    '史诗',
};

export const bgmApi = {
  async getLibrary(mood?: BgmMood): Promise<{ tracks: BgmTrack[]; total: number }> {
    const url = new URL(`${API_BASE}/api/bgm/library`);
    if (mood) url.searchParams.set('mood', mood);
    const res = await fetch(url.toString());
    if (!res.ok) throw new Error(`BGM library failed: ${res.status}`);
    return res.json() as Promise<{ tracks: BgmTrack[]; total: number }>;
  },

  async getSuggestions(scriptId: string, limit = 5): Promise<{ tracks: BgmTrack[] }> {
    const url = new URL(`${API_BASE}/api/bgm/suggest`);
    url.searchParams.set('scriptId', scriptId);
    url.searchParams.set('limit', String(limit));
    const res = await fetch(url.toString());
    if (!res.ok) throw new Error(`BGM suggest failed: ${res.status}`);
    return res.json() as Promise<{ tracks: BgmTrack[] }>;
  },

  async assign(
    scriptId: string,
    trackId: string,
    opts?: { volume?: number; fadeIn?: number; fadeOut?: number },
  ): Promise<BgmAssignmentResult> {
    const res = await apiFetch(`${API_BASE}/api/bgm/assign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scriptId, trackId, ...opts }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({ error: res.statusText })) as { error?: string };
      throw new Error(body.error ?? `BGM assign failed: ${res.status}`);
    }
    return res.json() as Promise<BgmAssignmentResult>;
  },

  async getAssignment(scriptId: string): Promise<BgmAssignmentResult> {
    const res = await apiFetch(`${API_BASE}/api/bgm/assignment/${encodeURIComponent(scriptId)}`);
    if (!res.ok) throw new Error(`BGM getAssignment failed: ${res.status}`);
    return res.json() as Promise<BgmAssignmentResult>;
  },
};

// ── Clip Assembly types (智能剪辑) ────────────────────────────

export type ClipTransition = 'cut' | 'fade' | 'dissolve' | 'slide' | 'zoom';
export type ClipAssetType = 'image' | 'video' | 'generated' | 'placeholder';

export interface ClipEntry {
  sceneIndex: number;
  sceneTitle: string;
  sceneDescription: string;
  assetId: string | null;
  assetType: ClipAssetType;
  assetUrl: string;
  matchReason: string;
  matchScore: number;
  durationFrames: number;
  transition: ClipTransition;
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

export interface ClipPlanResponse {
  id: string;
  scriptId: string;
  status: 'assembling' | 'completed' | 'failed';
  errorMessage: string | null;
  plan: ClipAssemblyPlan | null;
  updatedAt: number;
}

export interface SmartComposeReadiness {
  scriptId: string;
  sceneCount: number;
  hasClipPlan: boolean;
  hasBgm: boolean;
  hasTts: boolean;
  clipPlanStatus: string | null;
  ttsStatus: string | null;
  readyClips: number;
  totalClips: number;
  totalDurationSec: number;
  bgmTrackId: string | null;
}

export const CLIP_TRANSITION_LABELS: Record<ClipTransition, string> = {
  cut:      '硬切',
  fade:     '淡入淡出',
  dissolve: '溶解',
  slide:    '滑动',
  zoom:     '缩放',
};

export const clipApi = {
  async assemble(scriptId: string): Promise<{ planId: string; scriptId: string; status: string }> {
    const res = await apiFetch(`${API_BASE}/api/clip/assemble`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scriptId }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({ error: res.statusText })) as { error?: string };
      throw new Error(body.error ?? `Clip assemble failed: ${res.status}`);
    }
    return res.json() as Promise<{ planId: string; scriptId: string; status: string }>;
  },

  async getPlan(scriptId: string): Promise<ClipPlanResponse> {
    const res = await apiFetch(`${API_BASE}/api/clip/plan/${encodeURIComponent(scriptId)}`);
    if (!res.ok) throw new Error(`Clip getPlan failed: ${res.status}`);
    return res.json() as Promise<ClipPlanResponse>;
  },

  /** Fetch the smart-compose readiness for a script (clip plan, TTS, BGM status). */
  async getReadiness(scriptId: string): Promise<SmartComposeReadiness> {
    const res = await apiFetch(`${API_BASE}/api/clip/readiness/${encodeURIComponent(scriptId)}`);
    if (!res.ok) throw new Error(`getReadiness failed: ${res.status}`);
    return res.json() as Promise<SmartComposeReadiness>;
  },
};

// ── Tasks API (global progress panel) ────────────────────────

export interface TaskScriptRow {
  id: string;
  prompt: string | null;
  status: string | null;
  errorMessage: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface TaskTtsRow {
  id: string;
  scriptId: string;
  status: string | null;
  createdAt: number;
  completedAt: number | null;
}

export interface TaskRenderRow {
  id: string;
  scriptId: string | null;
  status: string;
  progress: number;
  retryCount: number;
  publicUrl: string | null;
  errorMessage: string | null;
  createdAt: number;
  completedAt: number | null;
}

export interface TaskClipRow {
  id: string;
  scriptId: string;
  status: string;
  errorMessage: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface TasksProgress {
  scripts: TaskScriptRow[];
  ttsJobs: TaskTtsRow[];
  renderJobs: TaskRenderRow[];
  clipPlans: TaskClipRow[];
  activeCount: number;
  timestamp: number;
}

export const tasksApi = {
  async getProgress(limit = 10): Promise<TasksProgress> {
    const res = await apiFetch(`${API_BASE}/api/tasks/progress?limit=${limit}`);
    if (!res.ok) throw new Error(`tasks getProgress failed: ${res.status}`);
    return res.json() as Promise<TasksProgress>;
  },
};

export const ttsApi = {
  async synthesize(scriptId: string, voiceType: VoiceOptionValue, speedRatio = 1.0): Promise<{ jobId: string }> {
    const res = await apiFetch(`${API_BASE}/api/tts/synthesize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scriptId, voiceType, speedRatio }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({ error: res.statusText })) as { error?: string };
      throw new Error(body.error ?? `TTS synthesize failed: ${res.status}`);
    }
    return res.json() as Promise<{ jobId: string }>;
  },

  async getJob(jobId: string): Promise<TtsJobResult> {
    const res = await apiFetch(`${API_BASE}/api/tts/job/${encodeURIComponent(jobId)}`);
    if (!res.ok) throw new Error(`TTS getJob failed: ${res.status}`);
    return res.json() as Promise<TtsJobResult>;
  },

  async getLatest(scriptId: string): Promise<TtsJobResult> {
    const res = await apiFetch(`${API_BASE}/api/tts/latest/${encodeURIComponent(scriptId)}`);
    if (!res.ok) throw new Error(`TTS getLatest failed: ${res.status}`);
    return res.json() as Promise<TtsJobResult>;
  },

  getSrtUrl(jobId: string): string {
    return `${API_BASE}/api/tts/srt/${encodeURIComponent(jobId)}`;
  },

  /** Re-trigger synthesis for a failed TTS job using its stored params. */
  async retryJob(jobId: string): Promise<{ jobId: string; status: string; sceneCount: number }> {
    const res = await apiFetch(`${API_BASE}/api/tts/retry/${encodeURIComponent(jobId)}`, {
      method: 'POST',
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({ error: res.statusText })) as { error?: string };
      throw new Error(body.error ?? `TTS retryJob failed: ${res.status}`);
    }
    return res.json() as Promise<{ jobId: string; status: string; sceneCount: number }>;
  },
};

export const coldStartApi = {
  async createBundle(params: {
    projectId: string;
    productTitle?: string;
    productCategory?: string;
    targetAudience?: string;
    campaignGoal?: string;
    bundleSize?: number;
  }): Promise<ColdStartBundleResult> {
    const res = await apiFetch(`${API_BASE}/api/cold-start/bundle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({ error: res.statusText })) as { error?: string };
      throw new Error(body.error ?? `createBundle failed: ${res.status}`);
    }
    return res.json() as Promise<ColdStartBundleResult>;
  },

  async getBundleStatus(bundleId: string): Promise<ColdStartBundleResult> {
    const res = await apiFetch(`${API_BASE}/api/cold-start/bundle/${encodeURIComponent(bundleId)}`);
    if (!res.ok) throw new Error(`getBundleStatus failed: ${res.status}`);
    return res.json() as Promise<ColdStartBundleResult>;
  },
};

export const attributionApi = {
  async logEvent(
    eventType: AttributionEventType,
    factors: AttributionFactors,
  ): Promise<void> {
    await fetch(`${API_BASE}/api/attribution/event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventType, factors }),
    });
  },

  async getSummary(windowDays = 30): Promise<AttributionSummary> {
    const url = new URL(`${API_BASE}/api/attribution/summary`);
    url.searchParams.set('windowDays', String(windowDays));
    const res = await fetch(url.toString());
    if (!res.ok) throw new Error(`attribution summary failed: ${res.status}`);
    return res.json() as Promise<AttributionSummary>;
  },
};

export const viralApi = {
  async analyze(params: {
    title: string;
    category?: string;
    sourceDescription: string;
    sourceUrl?: string;
  }): Promise<ViralTemplateRow> {
    const res = await apiFetch(`${API_BASE}/api/viral/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({ error: res.statusText })) as { error?: string };
      throw new Error(body.error ?? `analyze failed: ${res.status}`);
    }
    const data = await res.json() as { template: ViralTemplateRow };
    return data.template;
  },

  async list(category?: string): Promise<ViralTemplateRow[]> {
    const url = new URL(`${API_BASE}/api/viral/templates`);
    if (category) url.searchParams.set('category', category);
    const res = await fetch(url.toString());
    if (!res.ok) throw new Error(`list failed: ${res.status}`);
    const data = await res.json() as { templates: ViralTemplateRow[] };
    return data.templates;
  },

  async getTemplate(id: string): Promise<ViralTemplateRow> {
    const res = await apiFetch(`${API_BASE}/api/viral/templates/${encodeURIComponent(id)}`);
    if (!res.ok) throw new Error(`getTemplate failed: ${res.status}`);
    const data = await res.json() as { template: ViralTemplateRow };
    return data.template;
  },
};

// ── Polling utility ──────────────────────────────────────────

export interface PollUntilOptions<T> {
  maxAttempts?: number;
  initialIntervalMs?: number;
  maxIntervalMs?: number;
  backoffFactor?: number;
  retryOnError?: boolean;
  onTick?: (info: { attempt: number; value: T | null; nextDelayMs: number }) => void;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Poll a remote resource until `isDone` returns true or max attempts are reached.
 * Uses exponential backoff to avoid hammering the server on long-running tasks.
 */
export async function pollUntil<T>(
  poller: () => Promise<T>,
  isDone: (value: T) => boolean,
  options: PollUntilOptions<T> = {},
): Promise<T> {
  const maxAttempts = options.maxAttempts ?? 30;
  const initialIntervalMs = options.initialIntervalMs ?? 1000;
  const maxIntervalMs = options.maxIntervalMs ?? 6000;
  const backoffFactor = options.backoffFactor ?? 1.4;
  const retryOnError = options.retryOnError ?? true;

  let intervalMs = initialIntervalMs;
  let lastValue: T | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const value = await poller();
      lastValue = value;

      if (isDone(value)) {
        return value;
      }
    } catch (err) {
      if (!retryOnError || attempt === maxAttempts) {
        throw err;
      }
    }

    if (attempt < maxAttempts) {
      options.onTick?.({ attempt, value: lastValue, nextDelayMs: intervalMs });
      await sleep(intervalMs);
      intervalMs = Math.min(Math.round(intervalMs * backoffFactor), maxIntervalMs);
    }
  }

  throw new Error(`Polling timed out after ${maxAttempts} attempts`);
}

// ── Feedback API ──────────────────────────────────────────────

export interface FeedbackStats {
  scriptId: string;
  avgRating: number;
  count: number;
}

export const feedbackApi = {
  async rate(scriptId: string, rating: number, reason?: string, category?: string) {
    const res = await apiFetch(`${API_BASE}/api/feedback/rate`, {
      method: 'POST',
      body: JSON.stringify({ scriptId, rating, reason, category }),
    });
    if (!res.ok) throw new Error('Failed to submit feedback');
    return res.json() as Promise<{ id: string; message: string }>;
  },

  async getStats(scriptId: string) {
    const res = await apiFetch(`${API_BASE}/api/feedback/stats?scriptId=${scriptId}`);
    if (!res.ok) throw new Error('Failed to fetch feedback stats');
    return res.json() as Promise<FeedbackStats>;
  },

  async getRecent(limit = 20) {
    const res = await apiFetch(`${API_BASE}/api/feedback/recent?limit=${limit}`);
    if (!res.ok) throw new Error('Failed to fetch recent feedback');
    return res.json() as Promise<{ feedbacks: Array<{
      id: string; scriptId: string; rating: number;
      reason: string | null; category: string | null; createdAt: number;
    }> }>;
  },
};

// ── Billing API ───────────────────────────────────────────────

export const billingApi = {
  async getCurrent() {
    const res = await apiFetch(`${API_BASE}/api/billing/current`);
    if (!res.ok) throw new Error('Failed to fetch billing info');
    return res.json();
  },

  async getPlans() {
    const res = await apiFetch(`${API_BASE}/api/billing/plans`);
    if (!res.ok) throw new Error('Failed to fetch plans');
    return res.json() as Promise<{
      plans: Array<{
        id: string; name: string; slug: string;
        priceMonthly: number; quotaVideosPerMonth: number;
        quotaProjects: number; maxResolution: string;
        watermarkEnabled: boolean; features: string[];
      }>;
    }>;
  },

  async createCheckout(planId: string) {
    const res = await apiFetch(`${API_BASE}/api/billing/create-checkout`, {
      method: 'POST',
      body: JSON.stringify({ planId }),
    });
    if (!res.ok) throw new Error('Failed to create checkout');
    return res.json() as Promise<{ url: string }>;
  },

  async openPortal() {
    const res = await apiFetch(`${API_BASE}/api/billing/portal`, { method: 'POST' });
    if (!res.ok) throw new Error('Failed to open portal');
    return res.json() as Promise<{ url: string }>;
  },
};

// ── Auth API ──────────────────────────────────────────────────

export interface AuthUser {
  id: string;
  email: string;
  role: 'admin' | 'member';
  tenantId?: string;
  onboardingCompleted?: boolean;
}

export const authApi = {
  async login(email: string, password: string) {
    const res = await apiFetch(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) throw new Error('Invalid credentials');
    return res.json() as Promise<{
      accessToken: string; refreshToken: string;
      user: AuthUser;
    }>;
  },

  async register(email: string, password: string) {
    const res = await apiFetch(`${API_BASE}/api/auth/register`, {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Registration failed' }));
      throw new Error((err as { error?: string }).error || 'Registration failed');
    }
    return res.json() as Promise<{ id: string; email: string; role: string }>;
  },

  async refresh(refreshToken: string) {
    const res = await apiFetch(`${API_BASE}/api/auth/refresh`, {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) throw new Error('Token refresh failed');
    return res.json() as Promise<{ accessToken: string }>;
  },

  async completeOnboarding(data: { category?: string; productName?: string; productDesc?: string }) {
    const res = await apiFetch(`${API_BASE}/api/auth/onboarding`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Failed to save onboarding');
    return res.json() as Promise<{ success: boolean }>;
  },

  async getConfig() {
    const res = await fetch(`${API_BASE}/api/auth/config`);
    return res.json() as Promise<{ authRequired: boolean; registrationEnabled: boolean }>;
  },
};

// ── Admin API ─────────────────────────────────────────────────

export const adminApi = {
  async getDashboard() {
    const res = await apiFetch(`${API_BASE}/api/admin/dashboard`);
    if (!res.ok) throw new Error('Failed to fetch admin dashboard');
    return res.json() as Promise<{
      totalUsers: number; totalVideos: number;
      avgRating: number; totalFeedback: number;
      mrr: number; activeSubscriptions: number;
      recentFeedback: Array<{
        id: string; scriptId: string; rating: number;
        reason: string | null; category: string | null; createdAt: number;
      }>;
    }>;
  },

  async getUsers(page = 1, pageSize = 20) {
    const res = await apiFetch(`${API_BASE}/api/admin/users?page=${page}&pageSize=${pageSize}`);
    if (!res.ok) throw new Error('Failed to fetch users');
    return res.json() as Promise<{
      users: Array<{ id: string; email: string; role: string; tenantId: string | null; createdAt: number }>;
      page: number; pageSize: number;
    }>;
  },

  async getTenants() {
    const res = await apiFetch(`${API_BASE}/api/admin/tenants`);
    if (!res.ok) throw new Error('Failed to fetch tenants');
    return res.json() as Promise<{ tenants: Array<{ id: string; name: string; plan: string; createdAt: number }> }>;
  },
};

