/**
 * Correlation ID middleware for Hono.
 *
 * Reads X-Correlation-Id from request header. If absent or invalid,
 * generates a new ID. Sets X-Correlation-Id on the response and
 * stores the ID in the request context for downstream handlers.
 *
 * The correlation ID is NOT used for authentication, authorization,
 * tenant isolation, or idempotency.
 */

import type { Context, Next } from 'hono';
import { randomUUID } from 'crypto';

const CORRELATION_HEADER = 'X-Correlation-Id';

/** Maximum allowed length for caller-supplied correlation IDs. */
const MAX_CORRELATION_ID_LENGTH = 128;

/** Allowed characters: alphanumeric, hyphens, underscores, dots. */
const SAFE_ID_RE = /^[a-zA-Z0-9\-_.]+$/;

/**
 * Generates a short, unique correlation ID.
 */
export function generateCorrelationId(): string {
  return `corr-${randomUUID()}`;
}

/**
 * Validates a caller-supplied correlation ID.
 * Returns a sanitized string or null if the input is invalid.
 */
export function validateCorrelationId(raw: string | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_CORRELATION_ID_LENGTH) return null;
  if (!SAFE_ID_RE.test(trimmed)) return null;
  return trimmed;
}

/**
 * Middleware that ensures every request has a correlation ID.
 *
 * Usage:
 *   app.use('*', correlationIdMiddleware());
 */
export function correlationIdMiddleware() {
  return async (c: Context, next: Next) => {
    const headerValue = c.req.header(CORRELATION_HEADER);
    const correlationId = validateCorrelationId(headerValue) ?? generateCorrelationId();

    // Store in request context for downstream handlers
    c.set('correlationId', correlationId);

    // Always return in response header
    c.res.headers.set(CORRELATION_HEADER, correlationId);

    await next();
  };
}

/**
 * Retrieves the correlation ID from the request context.
 * Returns a fallback if middleware hasn't run.
 */
export function getCorrelationId(c: Context): string {
  return (c.get('correlationId') as string) ?? 'unknown';
}
