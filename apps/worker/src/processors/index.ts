/**
 * Worker-side processor wiring.
 *
 * Thin wrappers that inject worker-specific dependencies into the
 * shared `packages/job-processors` implementations.
 */

import { resolveLLMConfig } from '../lib/llm-config';
import type {
  ScriptGenerationJob,
  RenderExecutionJob,
  ComplianceCheckJob,
  TtsSynthesisJob,
} from 'queue';
import { renderCompositionToVideo } from 'video-engine';
import { createStorageAdapter } from 'storage';
import { TTSClient } from 'volcengine';
import path from 'path';
import fs from 'fs';
import os from 'os';

// ── Shared processors ───────────────────────────────────────
import {
  processScriptGeneration,
  processRenderJob,
  processComplianceCheck,
  processTtsSynthesis,
  createProductionRenderDeps,
  type ProgressEmitter,
  type ComplianceResult,
} from 'job-processors';

// ── Worker-specific deps ────────────────────────────────────

const renderStorage = createStorageAdapter('renders');
const TMP_DIR = path.join(os.tmpdir(), 'aigc-renders');
if (!fs.existsSync(TMP_DIR)) fs.mkdirSync(TMP_DIR, { recursive: true });

/** Worker-side heuristic fallback (simpler than server's — no keyword matching library). */
function workerHeuristicCheck(content: string): ComplianceResult {
  const lower = content.toLowerCase();
  const issues: ComplianceResult['issues'] = [];
  const patterns: Array<[string, string]> = [
    ['guarantee cure', 'Avoid unsubstantiated health claims'],
    ['100% effective', 'Avoid absolute efficacy claims'],
    ['zero risk', 'Investment/financial claims require disclaimers'],
  ];
  for (const [pattern, suggestion] of patterns) {
    if (lower.includes(pattern)) {
      issues.push({
        category: 'exaggerated_claim',
        severity: 'warning',
        field: 'scriptContent',
        description: `Detected potentially non-compliant phrase: "${pattern}"`,
        suggestion,
      });
    }
  }
  return {
    overallStatus: issues.length > 0 ? 'flagged' : 'passed',
    issues,
  };
}

// ── Processors (thin wrappers) ──────────────────────────────

const productionRenderDeps = createProductionRenderDeps();

export async function processScriptGen(job: ScriptGenerationJob): Promise<void> {
  return processScriptGeneration(job, {
    resolveLLMConfig: () => resolveLLMConfig(),
    renderDeps: productionRenderDeps,
  });
}

export async function processRender(job: RenderExecutionJob, emitProgress?: ProgressEmitter): Promise<void> {
  return processRenderJob(job, {
    renderComposition: (composition, outputPath, onProgress) =>
      renderCompositionToVideo(composition, outputPath, onProgress),
    uploadToStorage: (key, stream, contentType) => renderStorage.upload(key, stream, contentType),
    tmpDir: TMP_DIR,
  }, emitProgress);
}

export async function processCompliance(job: ComplianceCheckJob): Promise<void> {
  return processComplianceCheck(job, {
    resolveLLMConfig: (overrides) => resolveLLMConfig(overrides),
    heuristicCheck: workerHeuristicCheck,
  });
}

export async function processTTS(job: TtsSynthesisJob): Promise<void> {
  const tts = new TTSClient();
  const audioDir = process.env.AUDIO_DIR ?? path.join(process.cwd(), 'output', 'audio');
  return processTtsSynthesis(job, {
    synthesize: (params) => tts.synthesize({ ...params, encoding: 'mp3' as const }),
    audioDir,
    buildPublicUrl: (filename) => `/output/audio/${filename}`,
  });
}
