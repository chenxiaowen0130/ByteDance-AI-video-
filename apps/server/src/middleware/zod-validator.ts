/**
 * Zod validation middleware for Hono request bodies and query params.
 *
 * Usage:
 *   app.post('/api/scripts/generate', validateJson(GenerateScriptSchema), async (c) => {
 *     const body = c.get('validatedBody'); // fully typed
 *   });
 */

import type { Context, Next } from 'hono';
import type { ZodSchema } from 'zod';
import { problemDetail, ErrorTypes } from '../lib/problem-details';

/** Validate JSON request body against a Zod schema */
export function validateJson(schema: ZodSchema) {
  return async (c: Context, next: Next) => {
    const raw = await c.req.json().catch(() => null);
    if (raw === null) {
      return problemDetail(c, 400, 'Invalid JSON body', ErrorTypes.VALIDATION);
    }
    const result = schema.safeParse(raw);
    if (!result.success) {
      return problemDetail(c, 400, 'Validation failed', ErrorTypes.VALIDATION, {
        errors: result.error.flatten().fieldErrors,
      });
    }
    c.set('validatedBody', result.data);
    await next();
  };
}

/** Validate query parameters against a Zod schema */
export function validateQuery(schema: ZodSchema) {
  return async (c: Context, next: Next) => {
    const raw = Object.fromEntries(new URL(c.req.url).searchParams);
    const result = schema.safeParse(raw);
    if (!result.success) {
      return problemDetail(c, 400, 'Invalid query parameters', ErrorTypes.VALIDATION, {
        errors: result.error.flatten().fieldErrors,
      });
    }
    c.set('validatedQuery', result.data);
    await next();
  };
}

declare module 'hono' {
  interface ContextVariableMap {
    validatedBody: unknown;
    validatedQuery: unknown;
  }
}
