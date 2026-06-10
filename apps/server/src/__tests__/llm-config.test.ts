import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// Test the resolveLLMConfig dedup — no env mocks needed since it pulls from envConfig
describe('resolveLLMConfig', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.VOLC_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.LLM_PROVIDER;
    delete process.env.LLM_MODEL_NAME;
    delete process.env.LLM_BASE_URL;
    // Force module reload
    vi.resetModules();
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('returns mock provider when no API keys are set', async () => {
    const { resolveLLMConfig } = await import('../lib/llm-config');
    const config = resolveLLMConfig();
    expect(config.provider).toBe('mock');
    expect(config.apiKey).toBe('');
  });

  it('returns default model name and base URL', async () => {
    const { resolveLLMConfig } = await import('../lib/llm-config');
    const config = resolveLLMConfig();
    expect(config.modelName).toBe('doubao-pro-32k');
    expect(config.baseUrl).toBe('https://ark.cn-beijing.volces.com/api/v3');
  });

  it('accepts maxTokens and temperature overrides', async () => {
    const { resolveLLMConfig } = await import('../lib/llm-config');
    const config = resolveLLMConfig({ maxTokens: 1024, temperature: 0.3 });
    expect(config.maxTokens).toBe(1024);
    expect(config.temperature).toBe(0.3);
  });
});
