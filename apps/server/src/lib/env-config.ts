/**
 * Single source of truth for ALL environment variable reads.
 *
 * Validates required keys on startup. Routes import `envConfig` instead of
 * reading process.env directly — keeps secrets access auditable and provides
 * a natural extension point for a Secrets Manager (Vault, AWS SM, Doppler).
 */

function required(key: string): string {
  const val = process.env[key];
  if (!val && process.env.NODE_ENV === 'production') {
    console.error(`[env-config] FATAL: ${key} is required in production`);
    process.exit(1);
  }
  return val ?? '';
}

function optional(key: string, fallback: string): string {
  return process.env[key] ?? fallback;
}

export const envConfig = {
  // ── Server ──
  port: parseInt(optional('PORT', '3001'), 10),
  nodeEnv: optional('NODE_ENV', 'development'),
  frontendOrigin: optional('FRONTEND_ORIGIN', ''),

  // ── Directories ──
  uploadDir: optional('UPLOAD_DIR', './data/uploads'),
  outputDir: optional('OUTPUT_DIR', './data/output'),
  dataDir: optional('DATA_DIR', './data'),

  // ── Volcengine AI ──
  volcApiKey: required('VOLC_API_KEY'),
  volcAccessKeyId: optional('VOLC_ACCESS_KEY_ID', ''),
  volcSecretAccessKey: optional('VOLC_SECRET_ACCESS_KEY', ''),

  // ── OpenAI (optional fallback) ──
  openaiApiKey: optional('OPENAI_API_KEY', ''),

  // ── LLM config ──
  llmProvider: optional('LLM_PROVIDER', 'mock') as 'volcengine' | 'openai' | 'mock',
  llmModelName: optional('LLM_MODEL_NAME', 'doubao-pro-32k'),
  llmLiteModelName: optional('LLM_LITE_MODEL_NAME', ''),
  llmBaseUrl: optional('LLM_BASE_URL', 'https://ark.cn-beijing.volces.com/api/v3'),
  llmMaxTokens: parseInt(optional('LLM_MAX_TOKENS', '4096'), 10),
  llmTimeoutMs: parseInt(optional('LLM_TIMEOUT_MS', '60000'), 10),

  // ── Embedding ──
  embeddingApiKey: optional('EMBEDDING_API_KEY', ''),
  embeddingBaseUrl: optional('EMBEDDING_BASE_URL', ''),
  embeddingModel: optional('EMBEDDING_MODEL', 'text-embedding-3-small'),

  // ── Rate limiting ──
  rateLimitGlobalRpm: parseInt(optional('RATE_LIMIT_GLOBAL_RPM', '100'), 10),
  rateLimitLlmRpm: parseInt(optional('RATE_LIMIT_LLM_RPM', '10'), 10),

  // ── Queue ──
  queueAdapter: optional('QUEUE_ADAPTER', 'memory') as 'bullmq' | 'memory',
  redisUrl: optional('REDIS_URL', 'redis://localhost:6379'),

  // ── Auth ──
  authRequired: optional('AUTH_REQUIRED', 'false') === 'true',
  jwtSecret: optional('JWT_SECRET', ''),

  // ── Observability ──
  // Set METRICS_SECRET to require ?secret=<value> or X-Metrics-Secret header on /metrics
  metricsSecret: optional('METRICS_SECRET', ''),

  // ── Billing ──
  stripeSecretKey: optional('STRIPE_SECRET_KEY', ''),
  stripeWebhookSecret: optional('STRIPE_WEBHOOK_SECRET', ''),
  stripePricePro: optional('STRIPE_PRICE_PRO', ''),
  stripePriceEnterprise: optional('STRIPE_PRICE_ENTERPRISE', ''),
} as const;

// Log config on startup (mask secrets)
if (envConfig.nodeEnv !== 'production') {
  console.log('[env-config]', {
    port: envConfig.port,
    llmProvider: envConfig.llmProvider,
    llmModelName: envConfig.llmModelName,
    hasVolcApiKey: !!envConfig.volcApiKey,
    hasOpenAiApiKey: !!envConfig.openaiApiKey,
    queueAdapter: envConfig.queueAdapter,
  });
}

// Cross-validation: catch misconfigured providers at startup rather than at first request.
(function validateEnvConfig() {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (envConfig.llmProvider === 'volcengine' && !envConfig.volcApiKey) {
    errors.push('LLM_PROVIDER=volcengine requires VOLC_API_KEY');
  }
  if (envConfig.llmProvider === 'openai' && !envConfig.openaiApiKey) {
    errors.push('LLM_PROVIDER=openai requires OPENAI_API_KEY');
  }
  if (envConfig.llmProvider === 'mock') {
    warnings.push('LLM_PROVIDER=mock — AI calls will return mock/demo responses (no real generation)');
  }
  if (isNaN(envConfig.port) || envConfig.port < 1 || envConfig.port > 65535) {
    errors.push(`PORT must be a valid port number (1-65535), got: ${process.env.PORT}`);
  }
  if (envConfig.queueAdapter === 'bullmq' && !process.env.REDIS_URL) {
    errors.push('QUEUE_ADAPTER=bullmq requires REDIS_URL');
  }
  // Production must use BullMQ — InMemoryAdapter loses jobs on restart
  if (envConfig.queueAdapter === 'memory' && envConfig.nodeEnv === 'production') {
    errors.push('QUEUE_ADAPTER=memory is not allowed in production (jobs are lost on restart). Set QUEUE_ADAPTER=bullmq and provide REDIS_URL.');
  }
  // Production must have a fixed JWT_SECRET
  if (envConfig.nodeEnv === 'production' && !process.env.JWT_SECRET) {
    errors.push('JWT_SECRET is required in production');
  }

  if (warnings.length > 0) {
    for (const msg of warnings) {
      console.warn(`[env-config] WARNING: ${msg}`);
    }
  }

  if (errors.length > 0) {
    for (const msg of errors) {
      console.error(`[env-config] FATAL: ${msg}`);
    }
    process.exit(1);
  }
})();
