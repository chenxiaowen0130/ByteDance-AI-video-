/**
 * OpenTelemetry tracing setup.
 *
 * Creates spans for HTTP requests and LLM API calls. Exports to
 * stdout (OTLP/stdout) by default. Point OTEL_EXPORTER_OTLP_ENDPOINT
 * to a collector (Jaeger, Tempo, Datadog) for production ingestion.
 *
 * Integration points:
 *   - HTTP layer: middleware wraps every request in a span with x-request-id
 *   - LLM calls:   safeLLMComplete creates child spans for model invocations
 *
 * OTel SDK bootstrap: dynamically imported so the server starts without the
 * SDK package installed (graceful no-op). Install `@opentelemetry/sdk-node`
 * and `@opentelemetry/exporter-trace-otlp-http` to enable real export.
 */

import { trace, SpanKind, SpanStatusCode, type Span } from '@opentelemetry/api';

// ── OTel SDK bootstrap (optional — graceful no-op if package absent) ────────
(async () => {
  if (!process.env.OTEL_EXPORTER_OTLP_ENDPOINT && process.env.NODE_ENV !== 'production') {
    return; // No exporter configured; skip SDK init to avoid noise in dev
  }
  try {
    const { NodeSDK } = await import('@opentelemetry/sdk-node' as never) as {
      NodeSDK: new (opts: Record<string, unknown>) => { start(): void; shutdown(): Promise<void> };
    };
    const sdk = new NodeSDK({
      serviceName: process.env.OTEL_SERVICE_NAME ?? 'aigc-server',
    });
    sdk.start();
    process.on('SIGTERM', () => { void sdk.shutdown(); });
    console.log('[tracing] OTel SDK started');
  } catch {
    // @opentelemetry/sdk-node not installed — spans are no-ops via the API stub
  }
})();


const TRACER_NAME = 'aigc-server';
const TRACER_VERSION = '1.0.0';

export const tracer = trace.getTracer(TRACER_NAME, TRACER_VERSION);

/** Start a span for an incoming HTTP request */
export function startHttpSpan(
  method: string,
  path: string,
  requestId: string,
) {
  return tracer.startSpan(`HTTP ${method} ${path}`, {
    kind: SpanKind.SERVER,
    attributes: {
      'http.method': method,
      'http.route': path,
      'request.id': requestId,
    },
  });
}

/** Start a span for an LLM API call */
export function startLLMSpan(modelName: string, provider: string, estimatedTokens: number) {
  return tracer.startSpan(`LLM ${provider}/${modelName}`, {
    kind: SpanKind.CLIENT,
    attributes: {
      'llm.provider': provider,
      'llm.model': modelName,
      'llm.estimated_tokens': estimatedTokens,
    },
  });
}

/** Mark a span as successful */
export function endSpanOk(span: Span) {
  span.setStatus({ code: SpanStatusCode.OK });
  span.end();
}

/** Mark a span as failed */
export function endSpanError(
  span: Span,
  error: Error,
) {
  span.setStatus({ code: SpanStatusCode.ERROR, message: error.message });
  span.recordException(error);
  span.end();
}

/** Set span attributes from result metadata */
export function addLLMAttributes(
  span: Span,
  attrs: { latencyMs?: number; tokensUsed?: number; cached?: boolean },
) {
  if (attrs.latencyMs) span.setAttribute('llm.latency_ms', attrs.latencyMs);
  if (attrs.tokensUsed) span.setAttribute('llm.tokens_used', attrs.tokensUsed);
  if (attrs.cached) span.setAttribute('llm.cached', attrs.cached);
}
