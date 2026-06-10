/**
 * Render job processor — canonical implementation.
 */

import { db, renderJobs } from 'db';
import { eq } from 'drizzle-orm';
import type { RenderExecutionJob } from 'queue';
import type { SceneComposition } from 'shared';
import { writeTrace } from '../lib/trace';
import path from 'path';
import fs from 'fs';
import os from 'os';

export type ProgressEmitter = (jobId: string, data: Record<string, unknown>) => void;

export interface RenderProcessorDeps {
  /** Renders a composition to a video file. Injected so shared code doesn't depend on video-engine directly. */
  renderComposition: (
    composition: SceneComposition,
    outputPath: string,
    onProgress?: (frame: number, totalFrames: number) => void,
  ) => Promise<string>;
  /** Uploads a rendered file to storage, returning a public URL. */
  uploadToStorage: (key: string, stream: fs.ReadStream, contentType: string) => Promise<string>;
  /** Optional: increment a named metric counter. */
  onMetric?: (name: string) => void;
  /** Optional: temporary directory for intermediate render files. */
  tmpDir?: string;
}

export async function processRenderJob(
  job: RenderExecutionJob,
  deps: RenderProcessorDeps,
  emitProgress?: ProgressEmitter,
): Promise<void> {
  const t0 = Date.now();
  const tmpDir = deps.tmpDir ?? path.join(os.tmpdir(), 'aigc-renders');
  if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

  let lastProgressEmit = 0;
  const PROGRESS_EMIT_INTERVAL_MS = 500;

  const onProgress = (frame: number, totalFrames: number) => {
    const pct = totalFrames > 0 ? Math.round((frame / totalFrames) * 100) : 0;
    const now = Date.now();
    if (now - lastProgressEmit >= PROGRESS_EMIT_INTERVAL_MS) {
      lastProgressEmit = now;
      db.update(renderJobs).set({
        progress: pct, currentFrame: frame, totalFrames,
      }).where(eq(renderJobs.id, job.jobId)).catch(() => {});
      emitProgress?.(job.jobId, { status: 'running', progress: pct, currentFrame: frame, totalFrames });
    }
  };

  try {
    await db.update(renderJobs).set({
      status: 'running', startedAt: Date.now(), progress: 0, currentFrame: 0,
    }).where(eq(renderJobs.id, job.jobId));

    emitProgress?.(job.jobId, { status: 'running', progress: 0, currentFrame: 0 });

    const composition = JSON.parse(job.compositionJson) as SceneComposition;
    const tmpFilePath = path.join(tmpDir, `${job.jobId}.${job.outputFormat ?? 'mp4'}`);
    const outputPath = await deps.renderComposition(composition, tmpFilePath, onProgress);

    const storageKey = `${job.jobId}.${job.outputFormat ?? 'mp4'}`;
    const publicUrl = await deps.uploadToStorage(storageKey, fs.createReadStream(outputPath), `video/${job.outputFormat ?? 'mp4'}`);
    fs.promises.unlink(outputPath).catch(() => {});

    await db.update(renderJobs).set({
      status: 'completed', outputPath, publicUrl, progress: 100, completedAt: Date.now(),
    }).where(eq(renderJobs.id, job.jobId));

    emitProgress?.(job.jobId, { status: 'completed', progress: 100, publicUrl });
    deps.onMetric?.('render_jobs_completed');
    await writeTrace(job.jobId, 'render', 'completed', { latencyMs: Date.now() - t0 }).catch(() => {});
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    await db.update(renderJobs).set({
      status: 'failed', errorMessage: message, completedAt: Date.now(),
    }).where(eq(renderJobs.id, job.jobId));
    emitProgress?.(job.jobId, { status: 'failed', errorMessage: message });
    deps.onMetric?.('render_jobs_failed');
    await writeTrace(job.jobId, 'render', 'failed', { errorMessage: message }).catch(() => {});
    throw err;
  }
}
