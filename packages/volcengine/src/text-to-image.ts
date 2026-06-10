import type { VolcengineConfig, TextToImageParams, TextToImageResult } from './types';
import { createMockImageResult } from './mock';

const ARK_IMAGE_URL = 'https://ark.cn-beijing.volces.com/api/v3/images/generations';
const DEFAULT_MODEL = 'doubao-seedream-4-0-250828';

/**
 * Volcengine Text-to-Image client using Ark Seedream API.
 * Synchronous — returns image URL directly, no polling needed.
 * Falls back to mock mode when no API key is set.
 */
export class TextToImageClient {
  private apiKey: string;
  private useMock: boolean;

  constructor(config: Partial<VolcengineConfig> = {}) {
    this.apiKey = config.apiKey ?? process.env.VOLC_API_KEY ?? '';
    this.useMock = !this.apiKey;
    if (this.useMock) {
      console.log('[Volcengine/TextToImage] No VOLC_API_KEY — using mock mode');
    }
  }

  async generate(params: TextToImageParams): Promise<TextToImageResult> {
    if (this.useMock) {
      return createMockImageResult(params.prompt);
    }

    const body = {
      model: DEFAULT_MODEL,
      prompt: params.prompt,
      size: toSeedreamSize(params.width, params.height),
      response_format: 'url' as const,
      watermark: false,
      seed: params.seed ?? -1,
    };

    const response = await fetch(ARK_IMAGE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Volcengine TextToImage API error ${response.status}: ${err}`);
    }

    const data = (await response.json()) as {
      data?: { url?: string; b64_json?: string }[];
      error?: { message: string };
    };

    if (data.error) {
      throw new Error(`Volcengine TextToImage failed: ${data.error.message}`);
    }

    const imageUrl = data.data?.[0]?.url;
    const base64 = data.data?.[0]?.b64_json;

    return {
      jobId: `img-${Date.now()}`,
      status: 'succeeded',
      imageUrl,
      base64Image: base64,
    };
  }
}

/** Map width/height or defaults to Seedream size string. */
function toSeedreamSize(width?: number, height?: number): string {
  if (width && height) {
    const ratio = width / height;
    if (ratio > 2.2) return '21:9';
    if (ratio > 1.7) return '16:9';
    if (ratio > 1.2) return '4:3';
    if (ratio > 0.9) return '1:1';
    if (ratio > 0.55) return '3:4';
    return '9:16';
  }
  return '1K';
}
