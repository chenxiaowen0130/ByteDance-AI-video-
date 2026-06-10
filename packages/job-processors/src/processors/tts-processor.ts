/**
 * TTS synthesis processor — canonical implementation.
 *
 * Extracted from the worker's implementation (more feature-complete than
 * the server's version — supports scriptJson fallback and richer SRT generation).
 */

import { db, ttsJobs, scripts } from 'db';
import { eq } from 'drizzle-orm';
import type { TtsSynthesisJob } from 'queue';
import { writeTrace } from '../lib/trace';
import path from 'path';
import fs from 'fs';

// ── Helpers ─────────────────────────────────────────────────

function msToSrtTime(ms: number): string {
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1_000);
  const msRem = ms % 1_000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(msRem).padStart(3, '0')}`;
}

interface SceneSource {
  index: number;
  text: string;
  durationInFrames: number;
}

function extractScenes(scriptRow: typeof scripts.$inferSelect): SceneSource[] {
  // Prefer storyboard narration
  if (scriptRow.storyboardJson) {
    try {
      const sb = JSON.parse(scriptRow.storyboardJson) as {
        scenes?: Array<{
          index: number; title: string; description: string;
          durationInFrames: number; narration?: string; promptText?: string;
        }>;
      };
      if (Array.isArray(sb.scenes) && sb.scenes.length > 0) {
        return sb.scenes.map((s) => ({
          index: s.index,
          text: s.narration ?? s.promptText ?? s.description ?? s.title ?? '',
          durationInFrames: s.durationInFrames ?? 90,
        }));
      }
    } catch { /* fall through */ }
  }
  // Fallback to script scenes
  if (scriptRow.scriptJson) {
    try {
      const sc = JSON.parse(scriptRow.scriptJson) as {
        scenes?: Array<{ index: number; description: string; estimatedDurationFrames?: number }>;
        hook?: string; body?: string; callToAction?: string;
      };
      if (Array.isArray(sc.scenes) && sc.scenes.length > 0) {
        return sc.scenes.map((s) => ({
          index: s.index,
          text: s.description,
          durationInFrames: s.estimatedDurationFrames ?? 90,
        }));
      }
      const fullText = [sc.hook, sc.body, sc.callToAction].filter(Boolean).join(' ');
      if (fullText) return [{ index: 0, text: fullText, durationInFrames: 450 }];
    } catch { /* fall through */ }
  }
  return [];
}

function generateSRT(scenes: Array<{ index: number; text: string; durationMs: number }>): string {
  let cursor = 0;
  return scenes
    .map((scene, i) => {
      const start = cursor;
      const end = cursor + scene.durationMs;
      cursor = end;
      return `${i + 1}\n${msToSrtTime(start)} --> ${msToSrtTime(end)}\n${scene.text.replace(/\n/g, ' ').trim()}`;
    })
    .join('\n\n');
}

// ── Deps ────────────────────────────────────────────────────

export interface TtsProcessorDeps {
  /** Synthesize audio from text. Returns base64 audio data and duration. */
  synthesize: (params: {
    text: string;
    voiceType: string;
    speedRatio: number;
    encoding: string;
  }) => Promise<{ audioData: string; durationMs: number }>;
  /** Directory for saving audio files. */
  audioDir: string;
  /** Build public URL from filename. */
  buildPublicUrl: (filename: string) => string;
}

// ── Processor ───────────────────────────────────────────────

export async function processTtsSynthesis(
  job: TtsSynthesisJob,
  deps: TtsProcessorDeps,
): Promise<void> {
  const t0 = Date.now();

  try {
    const [scriptRow] = await db.select().from(scripts).where(eq(scripts.id, job.scriptId));
    if (!scriptRow) throw new Error(`Script ${job.scriptId} not found`);

    const scenes = extractScenes(scriptRow);
    if (scenes.length === 0) throw new Error('No scenes with text found in script');

    if (!fs.existsSync(deps.audioDir)) fs.mkdirSync(deps.audioDir, { recursive: true });

    const synthesisResults = await Promise.allSettled(
      scenes.map(async (scene) => {
        const result = await deps.synthesize({
          text: scene.text || '（无文本）',
          voiceType: job.voiceType,
          speedRatio: job.speedRatio,
          encoding: 'mp3',
        });

        let audioUrl = '';
        if (result.audioData) {
          const filename = `${job.ttsJobId}-scene${scene.index}.mp3`;
          const filePath = path.join(deps.audioDir, filename);
          fs.writeFileSync(filePath, Buffer.from(result.audioData, 'base64'));
          audioUrl = deps.buildPublicUrl(filename);
        }

        return {
          index: scene.index,
          text: scene.text,
          audioUrl,
          durationMs: result.durationMs ?? Math.ceil(scene.text.length * 100),
          durationInFrames: scene.durationInFrames,
          status: 'completed' as const,
        };
      }),
    );

    const scenesOutput = synthesisResults.map((r, i) => {
      if (r.status === 'fulfilled') return r.value;
      const fallbackMs = Math.ceil((scenes[i]?.text.length ?? 30) * 100);
      return {
        index: scenes[i]?.index ?? i,
        text: scenes[i]?.text ?? '',
        audioUrl: '',
        durationMs: fallbackMs,
        durationInFrames: scenes[i]?.durationInFrames ?? 90,
        status: 'failed' as const,
        error: (r.reason as Error)?.message,
      };
    });

    const srtContent = generateSRT(
      scenesOutput.map((s) => ({ index: s.index, text: s.text, durationMs: s.durationMs })),
    );

    await db.update(ttsJobs).set({
      scenesJson: JSON.stringify(scenesOutput),
      srtContent,
      status: 'completed',
      completedAt: Date.now(),
    }).where(eq(ttsJobs.id, job.ttsJobId));

    await writeTrace(job.ttsJobId, 'tts_synthesis', 'completed', { latencyMs: Date.now() - t0 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    await db.update(ttsJobs).set({
      status: 'failed',
      completedAt: Date.now(),
    }).where(eq(ttsJobs.id, job.ttsJobId));

    await writeTrace(job.ttsJobId, 'tts_synthesis', 'failed', { errorMessage: message });
    throw err;
  }
}
