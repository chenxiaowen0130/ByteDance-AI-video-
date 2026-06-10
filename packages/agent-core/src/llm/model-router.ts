import type { LLMProviderInterface } from './llm-client';
import type { LLMConfig, ModelInfo } from '../types/llm-types';

/**
 * Routes requests to the appropriate model based on task requirements.
 * Each task type (script, storyboard, composition) may use a different
 * model optimized for that task.
 */
export class ModelRouter {
  private provider: LLMProviderInterface;

  constructor(config: LLMConfig) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- lazy-load to avoid circular dep with LLM client
    const { createLLMClient } = require('./llm-client');
    this.provider = createLLMClient(config);
  }

  getProvider(): LLMProviderInterface {
    return this.provider;
  }

  /**
   * Returns model information for the current configuration.
   */
  getModelInfo(): ModelInfo {
    return {
      name: this.provider.name,
      provider: 'mock',
      capabilities: ['text-generation', 'json-mode'],
      contextWindow: 128000,
      costPer1kPrompt: 0,
      costPer1kCompletion: 0,
    };
  }
}
