/**
 * Delegates to packages/volcengine for all AI generation.
 * Keeps the same function signatures for backward compatibility
 * with route handlers while eliminating code duplication.
 */

import { TextToImageClient, TextToVideoClient, ImageToVideoClient, TTSClient } from 'volcengine';
import type { VolcengineJobStatus } from 'volcengine';
import { envConfig } from './env-config';

const t2i = new TextToImageClient({ apiKey: envConfig.volcApiKey });
const t2v = new TextToVideoClient({ apiKey: envConfig.volcApiKey });
const i2v = new ImageToVideoClient({ apiKey: envConfig.volcApiKey });
const tts = new TTSClient({
  apiKey: envConfig.volcApiKey,
  appId: process.env.VOLC_TTS_APP_ID ?? '',
  secretAccessKey: envConfig.volcSecretAccessKey,
});

export async function generateImage(prompt: string, width = 1280, height = 720): Promise<string> {
  const result = await t2i.generate({ prompt, width, height });
  return result.imageUrl ?? '';
}

export async function generateVideo(prompt: string): Promise<string> {
  const result = await t2v.generate({ prompt, duration: 5, resolution: '720p' });
  return result.videoUrl ?? '';
}

export async function generateVideoFromImage(imageUrl: string, prompt = ''): Promise<string> {
  const result = await i2v.generate({ imageUrl, prompt, duration: 5, resolution: '720p' });
  return result.videoUrl ?? '';
}

export async function synthesizeTTS(text: string): Promise<string> {
  const result = await tts.synthesize({ text, voiceType: 'zh_female_shuangkuaisisi', speedRatio: 1.0 });
  return result.audioData;
}

// ── Non-blocking variants for queue-based polling ─────────────

/** Submit a text-to-video task and return the task ID. Non-blocking. */
export async function submitTextToVideoTask(prompt: string): Promise<string> {
  return t2v.submit({ prompt, duration: 5, resolution: '720p' });
}

/** Check a text-to-video task once. Non-blocking. */
export async function pollTextToVideoOnce(taskId: string): Promise<VolcengineJobStatus> {
  return t2v.pollOnce(taskId);
}

/** Submit an image-to-video task and return the task ID. Non-blocking. */
export async function submitImageToVideoTask(imageUrl: string, prompt = ''): Promise<string> {
  return i2v.submit({ imageUrl, prompt, duration: 5, resolution: '720p' });
}

/** Check an image-to-video task once. Non-blocking. */
export async function pollImageToVideoOnce(taskId: string): Promise<VolcengineJobStatus> {
  return i2v.pollOnce(taskId);
}
