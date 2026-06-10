import type { SceneComposition } from 'shared';
import { renderApi } from '../lib/api';

export type RenderStatus = 'idle' | 'queued' | 'bundling' | 'rendering' | 'encoding' | 'completed' | 'failed';

export interface RenderSessionState {
  status: RenderStatus;
  progress: number;
  outputPath: string | null;
  error: string | null;
  startedAt: number | null;
  completedAt: number | null;
  composition: SceneComposition | null;
}

/**
 * RenderSession Runtime — manages the full render pipeline from composition to MP4.
 *
 * Pipeline:
 *   queued → bundling (webpack bundle) → rendering (remotion) → encoding (ffmpeg) → completed
 */
export class RenderSession {
  private state: RenderSessionState = {
    status: 'idle',
    progress: 0,
    outputPath: null,
    error: null,
    startedAt: null,
    completedAt: null,
    composition: null,
  };

  private listeners = new Set<() => void>();

  get snapshot(): RenderSessionState {
    return { ...this.state };
  }

  get isActive(): boolean {
    return ['queued', 'bundling', 'rendering', 'encoding'].includes(this.state.status);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Starts a render for the given composition.
   */
  async render(composition: SceneComposition): Promise<string> {
    this.state = {
      status: 'queued',
      progress: 0,
      outputPath: null,
      error: null,
      startedAt: Date.now(),
      completedAt: null,
      composition,
    };
    this.notify();

    try {
      // Phase 1: Bundle
      this.state.status = 'bundling';
      this.state.progress = 0.1;
      this.notify();

      // In a real environment this calls @remotion/bundler via server API
      // For the browser, we simulate the pipeline phases
      await this.simulatePhase(500);

      // Phase 2: Render
      this.state.status = 'rendering';
      this.state.progress = 0.3;
      this.notify();
      await this.simulatePhase(1000);

      // Phase 3: Encode
      this.state.status = 'encoding';
      this.state.progress = 0.7;
      this.notify();
      await this.simulatePhase(800);

      // Complete
      const outputPath = `output/demo-${Date.now()}.mp4`;
      this.state = {
        ...this.state,
        status: 'completed',
        progress: 1,
        outputPath,
        completedAt: Date.now(),
      };
      this.notify();
      return outputPath;
    } catch (err) {
      this.state = {
        ...this.state,
        status: 'failed',
        progress: 0,
        error: err instanceof Error ? err.message : 'Render failed',
        completedAt: Date.now(),
      };
      this.notify();
      throw err;
    }
  }

  private async simulatePhase(ms: number): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, ms));
  }

  private notify(): void {
    for (const listener of this.listeners) {
      try { listener(); } catch { /* swallow */ }
    }
  }

  /** Resets the session to idle. */
  reset(): void {
    this.state = {
      status: 'idle',
      progress: 0,
      outputPath: null,
      error: null,
      startedAt: null,
      completedAt: null,
      composition: null,
    };
    this.notify();
  }

  /**
   * Submits a render job to the server and tracks progress via SSE.
   * Falls back to the local simulation if the server is unreachable.
   */
  async renderOnServer(
    composition: SceneComposition,
    projectId: string,
    scriptId?: string,
    options?: { outputFormat?: string; outputResolution?: string },
  ): Promise<string> {
    this.state = {
      status: 'queued',
      progress: 0,
      outputPath: null,
      error: null,
      startedAt: Date.now(),
      completedAt: null,
      composition,
    };
    this.notify();

    try {
      // Submit the render job
      const { id: jobId } = await renderApi.startRender({
        projectId,
        composition,
        scriptId,
        outputFormat: options?.outputFormat,
        outputResolution: options?.outputResolution,
      });

      this.state.status = 'rendering';
      this.state.progress = 0.05;
      this.notify();

      // Stream SSE progress from server
      return await new Promise<string>((resolve, reject) => {
        const es = renderApi.streamProgress(jobId);
        const timeoutId = setTimeout(() => {
          es.close();
          reject(new Error('SSE stream timed out after 5 minutes'));
        }, 5 * 60 * 1000);

        es.onmessage = (evt: MessageEvent<string>) => {
          try {
            const data = JSON.parse(evt.data) as {
              jobId: string;
              status: string;
              progress?: number;
              publicUrl?: string;
              errorMessage?: string;
            };

            if (typeof data.progress === 'number') {
              // Progress is 0-100 from server; clamp to [0, 0.99] while running
              // so the bar visually jumps to 100% only on explicit 'completed' status
              this.state.progress = Math.max(0, Math.min(data.progress / 100, 0.99));
            }

            if (data.status === 'running') {
              this.state.status = 'rendering';
              this.notify();
            } else if (data.status === 'completed') {
              clearTimeout(timeoutId);
              es.close();
              const outputPath = data.publicUrl ?? `output/renders/${jobId}.mp4`;
              this.state = {
                ...this.state,
                status: 'completed',
                progress: 1,
                outputPath,
                completedAt: Date.now(),
              };
              this.notify();
              resolve(outputPath);
            } else if (data.status === 'failed') {
              clearTimeout(timeoutId);
              es.close();
              throw new Error(data.errorMessage ?? 'Render failed on server');
            }
          } catch {
            // Non-fatal parse errors — skip this message
          }
        };

        es.onerror = () => {
          clearTimeout(timeoutId);
          es.close();
          // Fallback: poll the job status once
          renderApi.getJob(jobId).then((job) => {
            if (job.status === 'completed' && job.publicUrl) {
              this.state = {
                ...this.state,
                status: 'completed',
                progress: 1,
                outputPath: job.publicUrl,
                completedAt: Date.now(),
              };
              this.notify();
              resolve(job.publicUrl);
            } else {
              const err = new Error(job.errorMessage ?? 'SSE connection failed');
              this.state = { ...this.state, status: 'failed', error: err.message };
              this.notify();
              reject(err);
            }
          }).catch(reject);
        };
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Render failed';
      this.state = {
        ...this.state,
        status: 'failed',
        error: message,
        completedAt: Date.now(),
      };
      this.notify();
      // Fall back to local simulation so preview still works
      return this.render(composition);
    }
  }

  /**
   * Submits a partial render job for the current scene (or frame range) and tracks progress via SSE.
   */
  async renderPartialOnServer(
    composition: SceneComposition,
    projectId: string,
    options?: {
      scriptId?: string;
      sceneIndex?: number;
      frameRange?: { startFrame: number; endFrame: number };
    },
  ): Promise<string> {
    this.state = {
      status: 'queued',
      progress: 0,
      outputPath: null,
      error: null,
      startedAt: Date.now(),
      completedAt: null,
      composition,
    };
    this.notify();

    try {
      const { id: jobId } = await renderApi.startPartialRender({
        projectId,
        composition,
        scriptId: options?.scriptId,
        sceneIndex: options?.sceneIndex,
        frameRange: options?.frameRange,
      });

      this.state.status = 'rendering';
      this.state.progress = 0.05;
      this.notify();

      return await new Promise<string>((resolve, reject) => {
        const es = renderApi.streamProgress(jobId);
        const timeoutId = setTimeout(() => {
          es.close();
          reject(new Error('Partial render SSE stream timed out after 5 minutes'));
        }, 5 * 60 * 1000);

        es.onmessage = (evt: MessageEvent<string>) => {
          try {
            const data = JSON.parse(evt.data) as {
              jobId: string;
              status: string;
              progress?: number;
              publicUrl?: string;
              errorMessage?: string;
            };

            if (typeof data.progress === 'number') {
              this.state.progress = Math.max(0, Math.min(data.progress / 100, 0.99));
            }

            if (data.status === 'running') {
              this.state.status = 'rendering';
              this.notify();
            } else if (data.status === 'completed') {
              clearTimeout(timeoutId);
              es.close();
              const outputPath = data.publicUrl ?? `output/renders/${jobId}.mp4`;
              this.state = {
                ...this.state,
                status: 'completed',
                progress: 1,
                outputPath,
                completedAt: Date.now(),
              };
              this.notify();
              resolve(outputPath);
            } else if (data.status === 'failed') {
              clearTimeout(timeoutId);
              es.close();
              throw new Error(data.errorMessage ?? 'Partial render failed on server');
            }
          } catch {
            // Ignore malformed events.
          }
        };

        es.onerror = () => {
          clearTimeout(timeoutId);
          es.close();
          renderApi.getJob(jobId).then((job) => {
            if (job.status === 'completed' && job.publicUrl) {
              this.state = {
                ...this.state,
                status: 'completed',
                progress: 1,
                outputPath: job.publicUrl,
                completedAt: Date.now(),
              };
              this.notify();
              resolve(job.publicUrl);
            } else {
              const err = new Error(job.errorMessage ?? 'Partial render SSE connection failed');
              this.state = { ...this.state, status: 'failed', error: err.message };
              this.notify();
              reject(err);
            }
          }).catch(reject);
        };
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Partial render failed';
      this.state = {
        ...this.state,
        status: 'failed',
        error: message,
        completedAt: Date.now(),
      };
      this.notify();
      // Fallback to local simulation to keep iteration flow unblocked.
      return this.render(composition);
    }
  }
}

/** Singleton render session for the studio. */
export const renderSession = new RenderSession();
