import type { LLMRequest, LLMResponse, LLMConfig } from '../types/llm-types';
import { OpenAIProvider } from './openai-provider';
import { VolcengineProvider } from './volcengine-provider';
import { MockLLMProvider } from './mock-provider';

export interface LLMProviderInterface {
  readonly name: string;
  complete(request: LLMRequest): Promise<LLMResponse>;
}

/**
 * Creates the appropriate LLM provider based on configuration.
 */
export function createLLMClient(config: LLMConfig): LLMProviderInterface {
  switch (config.provider) {
    case 'openai':
      return new OpenAIProvider(config);
    case 'volcengine':
      return new VolcengineProvider(config);
    case 'mock':
      return new MockLLMProvider(config);
    default:
      return new MockLLMProvider(config);
  }
}
