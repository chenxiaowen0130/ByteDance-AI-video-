/**
 * RFC 7807 Problem Details for HTTP APIs.
 *
 * https://datatracker.ietf.org/doc/html/rfc7807
 *
 * Usage:
 *   return problemDetail(c, 404, 'Script not found', 'script_not_found', { scriptId: id });
 */

import type { Context } from 'hono';

export interface ProblemDetail {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
  [key: string]: unknown;
}

export function problemDetail(
  c: Context,
  status: number,
  title: string,
  type?: string,
  extensions?: Record<string, unknown>,
) {
  const body: ProblemDetail = {
    type: type ?? `about:blank`,
    title,
    status,
    detail: title,
    instance: c.req.url,
    ...extensions,
  };
  return c.json(body, status as 400 | 401 | 403 | 404 | 409 | 413 | 429 | 500 | 503);
}

/** Canonical error types */
export const ErrorTypes = {
  VALIDATION: 'https://api.example.com/errors/validation',
  NOT_FOUND: 'https://api.example.com/errors/not-found',
  UNAUTHORIZED: 'https://api.example.com/errors/unauthorized',
  FORBIDDEN: 'https://api.example.com/errors/forbidden',
  RATE_LIMITED: 'https://api.example.com/errors/rate-limited',
  LLM_TIMEOUT: 'https://api.example.com/errors/llm-timeout',
  LLM_BUDGET: 'https://api.example.com/errors/llm-budget-exceeded',
  INTERNAL: 'https://api.example.com/errors/internal',
} as const;
