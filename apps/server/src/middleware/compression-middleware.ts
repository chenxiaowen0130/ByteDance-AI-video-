/**
 * Gzip/brotli response compression middleware for Hono.
 *
 * Compresses JSON responses > 1KB. Uses Node's native zlib for gzip.
 * For brotli support in production, place behind nginx/CDN.
 */

import { gzipSync, constants } from 'zlib';
import type { Context, Next } from 'hono';

const MIN_COMPRESS_BYTES = 1024;

export async function compressionMiddleware(c: Context, next: Next) {
  await next();

  // Only compress JSON responses
  const contentType = c.res.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) return;

  // Check if client accepts gzip
  const acceptEncoding = c.req.header('accept-encoding') ?? '';
  if (!acceptEncoding.includes('gzip')) return;

  // Get response body �?Hono stores it internally
  const body = await c.res.clone().text();
  if (!body || body.length < MIN_COMPRESS_BYTES) return;

  const compressed = gzipSync(body, { level: constants.Z_BEST_SPEED });
  c.res.headers.set('content-encoding', 'gzip');
  c.res.headers.set('content-length', String(compressed.length));
  return c.body(compressed);
}

