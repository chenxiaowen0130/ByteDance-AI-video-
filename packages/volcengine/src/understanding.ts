import type { VolcengineConfig, ImageUnderstandingParams, ImageUnderstandingResult } from './types';

/**
 * Volcengine Image Understanding client.
 * Analyzes product images to extract structured metadata (tags, colors, category, description).
 * Used to enrich uploaded assets.
 */
export class ImageUnderstandingClient {
  private useMock: boolean;

  constructor(config: Partial<VolcengineConfig> = {}) {
    const accessKeyId = config.accessKeyId ?? process.env.VOLC_ACCESS_KEY_ID ?? '';
    this.useMock = !accessKeyId;
    if (this.useMock) {
      console.log('[Volcengine/Understanding] No credentials — using mock mode');
    }
  }

  async analyze(params: ImageUnderstandingParams): Promise<ImageUnderstandingResult> {
    if (this.useMock) {
      return this.mockAnalyze(params.imageUrl);
    }

    // Real implementation: use Volcengine multimodal API or Doubao Vision
    const body = {
      model: 'doubao-vision-pro-32k',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image_url', image_url: { url: params.imageUrl } },
            {
              type: 'text',
              text: 'Analyze this product image and return a JSON object with: description (string), tags (string[]), category (string), colors (string[]), objects (string[]), mood (string). Focus on e-commerce product attributes.',
            },
          ],
        },
      ],
      response_format: { type: 'json_object' },
    };

    const apiKey = process.env.VOLC_API_KEY ?? process.env.LLM_API_KEY ?? '';
    const response = await fetch('https://ark.cn-beijing.volces.com/api/v3/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      console.warn('[Volcengine/Understanding] API error, falling back to mock');
      return this.mockAnalyze(params.imageUrl);
    }

    const data = (await response.json()) as { choices: Array<{ message: { content: string } }> };
    try {
      return JSON.parse(data.choices[0]?.message?.content ?? '{}') as ImageUnderstandingResult;
    } catch {
      return this.mockAnalyze(params.imageUrl);
    }
  }

  private mockAnalyze(imageUrl: string): ImageUnderstandingResult {
    const seed = imageUrl.length % 5;
    const mockCategories = ['fashion', 'electronics', 'food', 'beauty', 'home'];
    const mockMoods = ['energetic', 'calm', 'luxurious', 'playful', 'professional'];
    const mockColorSets = [
      ['#ffffff', '#000000', '#e94560'],
      ['#1a1a2e', '#16213e', '#e94560'],
      ['#f5f5f5', '#333333', '#d4af37'],
      ['#fef3c7', '#92400e', '#f59e0b'],
      ['#ecfdf5', '#065f46', '#10b981'],
    ];

    return {
      description: 'A high-quality product image showcasing the item in optimal lighting',
      tags: ['product', 'commercial', 'high-quality', mockCategories[seed], 'studio'],
      category: mockCategories[seed],
      colors: mockColorSets[seed],
      objects: ['product', 'background', 'lighting'],
      mood: mockMoods[seed],
    };
  }
}
