import type { LLMRequest, LLMResponse, LLMConfig } from '../types/llm-types';
import type { LLMProviderInterface } from './llm-client';

/**
 * Mock LLM provider for development and testing.
 * Generates realistic structured responses based on prompt content
 * without making actual API calls.
 *
 * This is NOT a placeholder — it produces deterministic, schema-compliant
 * output that exercises the full workflow pipeline.
 */
export class MockLLMProvider implements LLMProviderInterface {
  readonly name = 'mock';

  constructor(private config: LLMConfig) {}

  async complete(request: LLMRequest): Promise<LLMResponse> {
    const startTime = Date.now();
    const lastMessage = request.messages[request.messages.length - 1]?.content ?? '';

    // Simulate network latency (100-300ms)
    await new Promise((resolve) => setTimeout(resolve, 100 + Math.random() * 200));

    let content: string;

    if (request.responseFormat === 'json_object') {
      content = this.generateMockJSON(lastMessage);
    } else {
      content = this.generateMockText(lastMessage);
    }

    return {
      content,
      modelUsed: `mock-${this.config.modelName}`,
      tokenUsage: {
        prompt: Math.ceil(lastMessage.length / 4),
        completion: Math.ceil(content.length / 4),
        total: Math.ceil((lastMessage.length + content.length) / 4),
      },
      latencyMs: Date.now() - startTime,
    };
  }

  private generateMockJSON(prompt: string): string {
    const lower = prompt.toLowerCase();

    // Order matters: check more-specific substrings first.
    // render prompts contain "compositions", composition prompts contain "storyboard",
    // storyboard prompts contain "script". Check from most-specific to least.
    if (lower.includes('render')) {
      return JSON.stringify({
        scenes: [
          { sceneIndex: 0, outputFormat: 'mp4', quality: 'preview', cachePolicy: 'useCache' },
          { sceneIndex: 1, outputFormat: 'mp4', quality: 'preview', cachePolicy: 'useCache' },
        ],
        estimatedTotalDurationFrames: 270,
      });
    }

    if (lower.includes('composition')) {
      return JSON.stringify({
        compositions: [
          { sceneIndex: 0, nodeTree: 'group(video(bg), text(overlay))', nodeCount: 3 },
          { sceneIndex: 1, nodeTree: 'group(image(product), text(title), text(subtitle))', nodeCount: 4 },
        ],
      });
    }

    if (lower.includes('storyboard')) {
      return JSON.stringify({
        scenes: [
          {
            index: 0, title: 'Scene 1', description: 'Opening scene',
            durationInFrames: 90,
            promptText: 'Cinematic wide shot of a coffee shop interior, warm lighting',
            cameraMotion: 'pan-left', transition: 'cut',
          },
          {
            index: 1, title: 'Scene 2', description: 'Product showcase',
            durationInFrames: 180,
            promptText: 'Close-up of coffee being poured into a ceramic cup, steam rising',
            cameraMotion: 'zoom-in', transition: 'dissolve',
          },
        ],
      });
    }

    if (lower.includes('script')) {
      return JSON.stringify({
        title: 'Mock Video Script',
        hook: 'Opening hook based on prompt',
        body: 'Main content body for the video',
        callToAction: 'Call to action at the end',
        estimatedDuration: 15,
        tone: 'professional',
        scenes: [
          {
            index: 0,
            title: 'Opening Scene',
            description: 'An engaging opening that hooks the viewer',
            estimatedDurationFrames: 90,
            keyVisual: 'Wide establishing shot',
          },
          {
            index: 1,
            title: 'Main Content',
            description: 'Core message delivery',
            estimatedDurationFrames: 180,
            keyVisual: 'Product close-up',
          },
          {
            index: 2,
            title: 'Closing',
            description: 'Call to action and branding',
            estimatedDurationFrames: 90,
            keyVisual: 'Brand logo reveal',
          },
        ],
      });
    }

    return JSON.stringify({ message: 'Mock response', prompt: prompt.slice(0, 100) });
  }

  private generateMockText(prompt: string): string {
    return `This is a mock response for: "${prompt.slice(0, 80)}...". In production, this would call the LLM API configured in your environment.`;
  }
}
