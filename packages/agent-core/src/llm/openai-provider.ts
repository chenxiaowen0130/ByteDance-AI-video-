import type { LLMRequest, LLMResponse, LLMConfig } from '../types/llm-types';
import type { LLMProviderInterface } from './llm-client';

/**
 * OpenAI-compatible API provider.
 * Works with OpenAI, Azure OpenAI, and any OpenAI-compatible endpoint.
 */
export class OpenAIProvider implements LLMProviderInterface {
  readonly name = 'openai';

  constructor(private config: LLMConfig) {}

  async complete(request: LLMRequest): Promise<LLMResponse> {
    const startTime = Date.now();
    const baseUrl = this.config.baseUrl || 'https://api.openai.com/v1';
    const url = `${baseUrl}/chat/completions`;

    const body: Record<string, unknown> = {
      model: this.config.modelName,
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
      throw new Error(`OpenAI API error ${response.status}: ${errorText}`);
    }

    const data = (await response.json()) as {
      choices: Array<{ message: { content: string } }>;
      usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
    };

    const latencyMs = Date.now() - startTime;

    return {
      content: data.choices[0]?.message?.content ?? '',
      modelUsed: this.config.modelName,
      tokenUsage: data.usage
        ? {
            prompt: data.usage.prompt_tokens,
            completion: data.usage.completion_tokens,
            total: data.usage.total_tokens,
          }
        : undefined,
      latencyMs,
    };
  }
}
