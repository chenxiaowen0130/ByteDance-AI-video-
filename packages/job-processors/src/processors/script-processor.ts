/**
 * Script generation processor — canonical implementation.
 *
 * Dependencies are injected via `deps` — no direct imports of
 * server/worker-specific modules (env-config, metrics, etc.).
 */

import { db, scripts } from 'db';
import { eq } from 'drizzle-orm';
import { WorkflowRuntime, type LLMConfig, type RenderNodeDeps } from 'agent-core';
import type { ScriptGenerationJob } from 'queue';
import { writeTrace } from '../lib/trace';

export interface ScriptProcessorDeps {
  /** Resolves LLM configuration at call time (injected by caller). */
  resolveLLMConfig: () => LLMConfig;
  /** Production or fake render deps for the RenderExecutionNode. */
  renderDeps: RenderNodeDeps;
  /** Optional: increment a named metric counter. */
  onMetric?: (name: string) => void;
}

export async function processScriptGeneration(
  job: ScriptGenerationJob,
  deps: ScriptProcessorDeps,
): Promise<void> {
  const t0 = Date.now();

  try {
    await db.update(scripts).set({ status: 'generating' }).where(eq(scripts.id, job.scriptId));

    const runtime = new WorkflowRuntime(deps.resolveLLMConfig(), deps.renderDeps);
    const output = await runtime.generateFromPrompt(job.prompt, {
      productCategory: job.productCategory,
      tone: job.tone as 'professional' | 'casual' | 'urgent' | 'storytelling',
      targetAudience: job.targetAudience,
      durationTarget: job.durationTarget,
      stylePreset: job.stylePreset as 'cinematic' | 'commercial' | 'documentary' | 'anime' | 'luxury' | 'tech',
    });

    await db.update(scripts).set({
      scriptJson: JSON.stringify(output.script),
      storyboardJson: JSON.stringify(output.storyboard),
      compositionsJson: JSON.stringify(output.sceneCompositions),
      status: 'completed',
      updatedAt: Date.now(),
    }).where(eq(scripts.id, job.scriptId));

    deps.onMetric?.('script_generations');
    await writeTrace(job.scriptId, 'script_generation', 'completed', { latencyMs: Date.now() - t0 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    await db.update(scripts).set({
      status: 'failed',
      errorMessage: message,
      updatedAt: Date.now(),
    }).where(eq(scripts.id, job.scriptId));

    await writeTrace(job.scriptId, 'script_generation', 'failed', { errorMessage: message, latencyMs: Date.now() - t0 });
    throw err;
  }
}
