import { logger } from './logger';
import { LLMTimeoutError, LLMBudgetExceededError, LLMResponseError } from './errors';
import { semanticCache } from './semantic-cache';
import { envConfig } from './env-config';
import * as metrics from './metrics';

const DEFAULT_TIMEOUT_MS = 30_000;

export interface SafeLLMOptions {
  timeoutMs?: number;
  maxTokens?: number;
  cache?: boolean;
  cacheTtlMs?: number;
}

function estimateTokens(messages: Array<{ role: string; content?: string }>): number {
  let chars = 0;
  for (const m of messages) {
    if (m.content) chars += m.content.length;
  }
  return Math.ceil(chars / 4);
}

export interface LLMClient {
  complete(params: {
    messages: Array<{ role: string; content: string }>;
    responseFormat?: string;
    temperature?: number;
    maxTokens?: number;
    modelName?: string;
  }): Promise<{ content: string }>;
}

export async function safeLLMComplete(
  llm: LLMClient,
  params: {
    messages: Array<{ role: string; content: string }>;
    responseFormat?: string;
    temperature?: number;
    maxTokens?: number;
    modelName?: string;
  },
  opts: SafeLLMOptions = {},
): Promise<{ content: string }> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxTokens = opts.maxTokens ?? envConfig.llmMaxTokens;

  // ── Token budget pre-check ──────────────────────────────
  const estimated = estimateTokens(params.messages);
  if (estimated > maxTokens) {
    metrics.inc('llm_budget_exceeded');
    throw new LLMBudgetExceededError(estimated, maxTokens);
  }

  // ── Semantic cache ──────────────────────────────────────
  const modelName = params.modelName ?? envConfig.llmModelName;
  if (opts.cache) {
    const cacheKey = semanticCache.keyFromMessages(params.messages, modelName);
    const cached = semanticCache.get(cacheKey);
    if (cached) {
      metrics.inc('llm_cache_hits');
      return { content: cached };
    }
  }

  // ── Timeout ─────────────────────────────────────────────
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const result = await llm.complete(params);
    metrics.inc('llm_calls_total');

    // Store in cache on success
    if (opts.cache) {
      const cacheKey = semanticCache.keyFromMessages(params.messages, modelName);
      semanticCache.set(cacheKey, result.content, opts.cacheTtlMs);
    }

    return result;
  } catch (err: unknown) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    if (isAbort) {
      metrics.inc('llm_timeouts_total');
      throw new LLMTimeoutError(params.modelName ?? 'unknown', timeoutMs);
    }
    metrics.inc('llm_errors_total');
    logger.error({ err }, 'LLM call failed');
    throw new LLMResponseError(err instanceof Error ? err.message : String(err));
  } finally {
    clearTimeout(timer);
  }
}
