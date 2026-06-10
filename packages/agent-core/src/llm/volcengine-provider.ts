import type { LLMRequest, LLMResponse, LLMConfig } from '../types/llm-types';
import type { LLMProviderInterface } from './llm-client';

/**
 * Volcengine Doubao (豆包) API provider.
 * Uses the Volcengine Ark endpoint for chat completions.
 */
export class VolcengineProvider implements LLMProviderInterface {
  readonly name = 'volcengine';

  constructor(private config: LLMConfig) {}

  async complete(request: LLMRequest): Promise<LLMResponse> {
    const startTime = Date.now();
    const baseUrl =
      this.config.baseUrl || 'https://ark.cn-beijing.volces.com/api/v3';
    const url = `${baseUrl}/chat/completions`;

    const body: Record<string, unknown> = {
      model: this.config.modelName || 'doubao-pro-32k',
      messages: request.messages.map((m) => ({ role: m.role, content: m.content })),
      max_tokens: request.maxTokens ?? this.config.maxTokens,
      temperature: request.temperature ?? this.config.temperature,
    };

    if (request.responseFormat === 'json_object') {
      body.response_format = { type: 'json_object' };
    }

    const controller = new AbortController();
    const timeoutMs = this.config.timeoutMs ?? 60_000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Volcengine API error ${response.status}: ${errorText}`);
    }

    const data = (await response.json()) as {
      choices: Array<{ message: { content: string } }>;
    };

    const latencyMs = Date.now() - startTime;

    return {
      content: data.choices[0]?.message?.content ?? '',
      modelUsed: this.config.modelName,
      latencyMs,
    };
  }
}
