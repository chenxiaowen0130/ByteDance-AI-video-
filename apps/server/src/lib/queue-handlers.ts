/**
 * Server-side queue handler wiring.
 *
 * Thin DI layer that injects server-specific dependencies into the
 * shared `packages/job-processors` implementations.
 */

import { TTSClient } from 'volcengine';
import { resolveLLMConfig } from './llm-config';
import * as metrics from './metrics';
import { heuristicCheck } from '../routes/compliance-route';
import type {
  ScriptGenerationJob,
  TtsSynthesisJob,
  ComplianceCheckJob,
  AssetEmbeddingJob,
  RenderExecutionJob,
} from 'queue';
import { renderCompositionToVideo } from 'video-engine';
import { createStorageAdapter } from 'storage';
import os from 'os';
import path from 'path';
import fs from 'fs';

// ── Shared processors ───────────────────────────────────────
import {
  processScriptGeneration,
  processRenderJob,
  processComplianceCheck,
  processTtsSynthesis,
  processAssetEmbedding,
  createProductionRenderDeps,
  type ProgressEmitter,
} from 'job-processors';

// ── Server-specific wiring ──────────────────────────────────
import { buildAssetEmbeddingText, embedText } from './embedding';
import { upsertAssetEmbedding } from './vector-store';

const renderStorage = createStorageAdapter('renders');
const TMP_RENDER_DIR = path.join(os.tmpdir(), 'aigc-renders-server');
if (!fs.existsSync(TMP_RENDER_DIR)) fs.mkdirSync(TMP_RENDER_DIR, { recursive: true });

function parseMetadata(raw: string | null): Record<string, unknown> {
  try { return raw ? JSON.parse(raw) : {}; } catch { return {}; }
}

/** Wraps server's resolveLLMConfig to ensure required fields are non-optional. */
function resolveLLMConfigSafe(overrides?: { maxTokens?: number; temperature?: number }) {
  const cfg = resolveLLMConfig(overrides);
  return {
    ...cfg,
    maxTokens: cfg.maxTokens ?? 4096,
    temperature: cfg.temperature ?? 0.7,
  };
}

// ── Queue handler wrappers (thin DI layer) ──────────────────

export async function handleAssetEmbedding(job: AssetEmbeddingJob): Promise<void> {
  return processAssetEmbedding(job, {
    buildEmbeddingText: buildAssetEmbeddingText,
    embedText,
    upsertToVectorStore: upsertAssetEmbedding,
    parseMetadata,
  });
}

const productionRenderDeps = createProductionRenderDeps();

export async function handleScriptGeneration(job: ScriptGenerationJob): Promise<void> {
  return processScriptGeneration(job, {
    resolveLLMConfig: () => resolveLLMConfigSafe(),
    renderDeps: productionRenderDeps,
    onMetric: (name) => metrics.inc(name),
  });
}

export async function handleTtsSynthesis(job: TtsSynthesisJob): Promise<void> {
  const tts = new TTSClient();
  const audioDir = process.env.AUDIO_DIR ?? path.join(process.cwd(), 'output', 'audio');
  return processTtsSynthesis(job, {
    synthesize: (params) => tts.synthesize({ ...params, encoding: 'mp3' as const }),
    audioDir,
    buildPublicUrl: (filename) => `/output/audio/${filename}`,
  });
}

export async function handleComplianceCheck(job: ComplianceCheckJob): Promise<void> {
  return processComplianceCheck(job, {
    resolveLLMConfig: (overrides) => resolveLLMConfigSafe(overrides),
    heuristicCheck,
    onMetric: (name) => metrics.inc(name),
  });
}

export async function handleRenderExecution(job: RenderExecutionJob, emitProgress?: ProgressEmitter): Promise<void> {
  return processRenderJob(job, {
    renderComposition: (composition, outputPath, onProgress) =>
      renderCompositionToVideo(composition, outputPath, onProgress),
    uploadToStorage: (key, stream, contentType) => renderStorage.upload(key, stream, contentType),
    tmpDir: TMP_RENDER_DIR,
    onMetric: (name) => metrics.inc(name),
  }, emitProgress);
}
