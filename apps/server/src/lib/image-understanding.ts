/**
 * Inline image understanding — calls Volcengine Doubao Vision API or falls back to mock.
 * Self-contained to avoid workspace package build dependency issues.
 */

export interface UnderstandingResult {
  description: string;
  tags: string[];
  category: string;
  colors: string[];
  objects: string[];
  mood: string;
}

function mockAnalyze(imageUrl: string): UnderstandingResult {
  const seed = imageUrl.length % 5;
  const categories = ['fashion', 'electronics', 'food', 'beauty', 'home'];
  const moods = ['energetic', 'calm', 'luxurious', 'playful', 'professional'];
  const colorSets = [
    ['#ffffff', '#000000', '#e94560'],
    ['#1a1a2e', '#16213e', '#0f3460'],
    ['#f5f5f5', '#333333', '#d4af37'],
    ['#fef3c7', '#92400e', '#f59e0b'],
    ['#ecfdf5', '#065f46', '#10b981'],
  ];
  return {
    description: 'A high-quality product image showcasing the item in optimal lighting',
    tags: ['product', 'commercial', 'high-quality', categories[seed]!, 'studio'],
    category: categories[seed]!,
    colors: colorSets[seed]!,
    objects: ['product', 'background', 'lighting'],
    mood: moods[seed]!,
  };
}

export async function analyzeImage(imageUrl: string): Promise<UnderstandingResult> {
  const apiKey = process.env.VOLC_API_KEY ?? process.env.LLM_API_KEY ?? '';
  if (!apiKey) {
    return mockAnalyze(imageUrl);
  }

  try {
    const body = {
      model: 'doubao-vision-pro-32k',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image_url', image_url: { url: imageUrl } },
            {
              type: 'text',
              text: 'Analyze this product image and return a JSON object with: description (string), tags (string[]), category (string), colors (string[]), objects (string[]), mood (string). Focus on e-commerce product attributes.',
            },
          ],
        },
      ],
      response_format: { type: 'json_object' },
    };

    const response = await fetch('https://ark.cn-beijing.volces.com/api/v3/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      console.warn('[understanding] API error, using mock');
      return mockAnalyze(imageUrl);
    }

    const data = (await response.json()) as { choices: Array<{ message: { content: string } }> };
    return JSON.parse(data.choices[0]?.message?.content ?? '{}') as UnderstandingResult;
  } catch {
    return mockAnalyze(imageUrl);
  }
}
