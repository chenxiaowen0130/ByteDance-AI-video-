/**
 * LLM configuration resolver for the worker process.
 * Mirrors apps/server/src/lib/llm-config.ts — reads the same env vars
 * so both server and worker use the same model without cross-package imports.
 */

export interface ResolvedLLMConfig {
  provider: 'volcengine' | 'openai' | 'mock';
  apiKey: string;
  modelName: string;
  baseUrl: string;
  maxTokens: number;
  temperature: number;
  timeoutMs?: number;
}

export function resolveLLMConfig(overrides?: {
  maxTokens?: number;
  temperature?: number;
}): ResolvedLLMConfig {
  const provider = (process.env.LLM_PROVIDER ?? 'mock') as 'volcengine' | 'openai' | 'mock';
  const apiKey = process.env.VOLC_API_KEY ?? process.env.OPENAI_API_KEY ?? '';
  const modelName = process.env.LLM_MODEL_NAME ?? 'doubao-pro-32k';
  const baseUrl = process.env.LLM_BASE_URL ?? 'https://ark.cn-beijing.volces.com/api/v3';
  const defaultMaxTokens = parseInt(process.env.LLM_MAX_TOKENS ?? '4096', 10);
  const defaultTimeoutMs = parseInt(process.env.LLM_TIMEOUT_MS ?? '60000', 10);

  return {
    provider,
    apiKey,
    modelName,
    baseUrl,
    maxTokens: overrides?.maxTokens ?? defaultMaxTokens,
    temperature: overrides?.temperature ?? 0.7,
    timeoutMs: defaultTimeoutMs,
  };
}
