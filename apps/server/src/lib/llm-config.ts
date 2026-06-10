/**
 * Canonical resolveLLMConfig — ONE definition, imported by all routes.
 * Supports task-type-aware model routing to optimize cost:
 *   - 'creative' → primary model (doubao-pro-32k / gpt-4o)
 *   - 'structured' / 'classification' → lite model (doubao-lite / gpt-4o-mini)
 */

import { envConfig } from './env-config';

export interface ResolvedLLMConfig {
  provider: 'volcengine' | 'openai' | 'mock';
  apiKey: string;
  modelName: string;
  baseUrl: string;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
}

export type LLMTaskType = 'creative' | 'structured' | 'classification';

const TASK_MODEL_MAP: Record<LLMTaskType, string | undefined> = {
  creative:       undefined, // uses default llmModelName
  structured:     envConfig.llmLiteModelName,
  classification: envConfig.llmLiteModelName,
};

export function resolveLLMConfig(overrides?: {
  taskType?: LLMTaskType;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
}): ResolvedLLMConfig {
  const taskModel = overrides?.taskType ? TASK_MODEL_MAP[overrides.taskType] : undefined;
  return {
    provider: envConfig.llmProvider,
    apiKey: envConfig.volcApiKey || envConfig.openaiApiKey,
    modelName: taskModel || envConfig.llmModelName,
    baseUrl: envConfig.llmBaseUrl,
    maxTokens: overrides?.maxTokens,
    temperature: overrides?.temperature,
    timeoutMs: overrides?.timeoutMs ?? envConfig.llmTimeoutMs,
  };
}
