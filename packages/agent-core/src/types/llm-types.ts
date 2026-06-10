import { z } from 'zod';

// ── LLM Provider Configuration ───────────────────────────────

export const LLMProviderSchema = z.enum(['openai', 'volcengine', 'mock']);
export type LLMProvider = z.infer<typeof LLMProviderSchema>;

export const LLMConfigSchema = z.object({
  provider: LLMProviderSchema.default('mock'),
  apiKey: z.string().default(''),
  modelName: z.string().default('gpt-4o'),
  baseUrl: z.string().default(''),
  maxTokens: z.number().int().positive().default(4096),
  temperature: z.number().min(0).max(2).default(0.7),
  /** Request timeout in milliseconds. Defaults to 60 000 (1 min) if unset. */
  timeoutMs: z.number().int().positive().optional(),
});
export type LLMConfig = z.infer<typeof LLMConfigSchema>;

// ── LLM Request / Response ───────────────────────────────────

export const LLMMessageSchema = z.object({
  role: z.enum(['system', 'user', 'assistant']),
  content: z.string(),
});
export type LLMMessage = z.infer<typeof LLMMessageSchema>;

export const LLMRequestSchema = z.object({
  messages: z.array(LLMMessageSchema),
  temperature: z.number().min(0).max(2).optional(),
  maxTokens: z.number().int().positive().optional(),
  responseFormat: z.enum(['text', 'json_object']).default('text'),
});
export type LLMRequest = z.infer<typeof LLMRequestSchema>;

export const LLMResponseSchema = z.object({
  content: z.string(),
  modelUsed: z.string(),
  tokenUsage: z.object({
    prompt: z.number().int().nonnegative(),
    completion: z.number().int().nonnegative(),
    total: z.number().int().nonnegative(),
  }).optional(),
  latencyMs: z.number().nonnegative(),
});
export type LLMResponse = z.infer<typeof LLMResponseSchema>;

// ── Model Capabilities ───────────────────────────────────────

export const ModelCapabilitySchema = z.enum([
  'text-generation',
  'json-mode',
  'vision',
  'function-calling',
  'long-context',
]);
export type ModelCapability = z.infer<typeof ModelCapabilitySchema>;

export const ModelInfoSchema = z.object({
  name: z.string(),
  provider: LLMProviderSchema,
  capabilities: z.array(ModelCapabilitySchema),
  contextWindow: z.number().int().positive(),
  costPer1kPrompt: z.number().nonnegative(),
  costPer1kCompletion: z.number().nonnegative(),
});
export type ModelInfo = z.infer<typeof ModelInfoSchema>;
