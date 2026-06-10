import type { TextToImageResult, VolcengineJobStatus } from './types';

/** Mock image generation: returns placeholder image URL */
export function createMockImageResult(prompt: string): TextToImageResult {
  const seed = Math.abs(prompt.split('').reduce((a, c) => a + c.charCodeAt(0), 0)) % 1000;
  return {
    jobId: `mock-img-${Date.now()}`,
    status: 'succeeded',
    imageUrl: `https://picsum.photos/seed/${seed}/1280/720`,
  };
}

/** Mock video generation: simulates async job polling for Ark API */
export async function createMockVideoResult(jobId: string): Promise<VolcengineJobStatus> {
  await new Promise((r) => setTimeout(r, 1000));
  return {
    jobId,
    status: 'succeeded',
    resultUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
  };
}

/** Generate a mock task ID for Ark content generation API */
export function createMockTaskId(): string {
  return `cgt-mock-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
