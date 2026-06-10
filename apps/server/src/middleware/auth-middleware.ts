/**
 * Authentication middleware for Hono.
 *
 * Supports dual auth channels:
 *   1. Authorization: Bearer <JWT>  (for browser / web clients)
 *   2. X-Api-Key: <key>            (for CI / external automation)
 *
 * Sets `c.set('auth', { userId, role, tenantId })` on success.
 * Returns 401 on failure.
 */

import type { Context, Next } from 'hono';
import { createHash } from 'crypto';
import { verifyAccessToken, type TokenPayload } from '../lib/token-service';
import { db, apiKeys } from 'db';
import { eq, and, isNull } from 'drizzle-orm';

interface AuthContext {
  userId: string;
  role: 'admin' | 'member';
  tenantId?: string;
}

// Extend Hono's ContextVariableMap so c.get('auth') is typed
declare module 'hono' {
  interface ContextVariableMap {
    auth: AuthContext;
  }
}

async function authenticateByJwt(token: string): Promise<AuthContext | null> {
  try {
    const payload: TokenPayload = await verifyAccessToken(token);
    return {
      userId: payload.userId,
      role: payload.role,
      tenantId: payload.tenantId,
    };
  } catch {
    return null;
  }
}

async function authenticateByApiKey(key: string): Promise<AuthContext | null> {
  const keyHash = createHash('sha256').update(key).digest('hex');

  const [row] = await db
    .select({
      userId: apiKeys.userId,
      revokedAt: apiKeys.revokedAt,
      expiresAt: apiKeys.expiresAt,
    })
    .from(apiKeys)
    .where(and(eq(apiKeys.keyHash, keyHash), isNull(apiKeys.revokedAt)))
    .limit(1);

  if (!row) return null;

  // Check expiration
  if (row.expiresAt && row.expiresAt < Date.now()) return null;

  // Update last_used_at — best-effort, non-blocking (auth still succeeds if this fails)
  db.update(apiKeys).set({ lastUsedAt: Date.now() }).where(eq(apiKeys.keyHash, keyHash)).catch(() => {});

  // Re-check revocation after update to close race window:
  // if the key was revoked between the SELECT and the UPDATE, reject.
  const [recheck] = await db
    .select({ revokedAt: apiKeys.revokedAt })
    .from(apiKeys)
    .where(eq(apiKeys.keyHash, keyHash))
    .limit(1);
  if (recheck?.revokedAt) return null;

  return { userId: row.userId, role: 'member' }; // API keys default to member role
}

export async function authMiddleware(c: Context, next: Next) {
  // Skip auth for login/register/refresh endpoints
  const path = c.req.path;
  if (path.startsWith('/api/auth/') && path !== '/api/auth/api-keys') {
    return next();
  }

  // 1. Try Bearer token
  const authHeader = c.req.header('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7);
    const ctx = await authenticateByJwt(token);
    if (ctx) {
      c.set('auth', ctx);
      return next();
    }
    return c.json({ error: 'unauthorized', message: 'Invalid or expired access token' }, 401);
  }

  // 2. Try API key
  const apiKey = c.req.header('x-api-key');
  if (apiKey) {
    const ctx = await authenticateByApiKey(apiKey);
    if (ctx) {
      c.set('auth', ctx);
      return next();
    }
    return c.json({ error: 'unauthorized', message: 'Invalid or revoked API key' }, 401);
  }

  // 3. No credentials provided — allow in development, reject in production
  if (process.env.NODE_ENV !== 'production' && process.env.AUTH_REQUIRED !== 'true') {
    c.set('auth', { userId: 'anonymous', role: 'admin' });
    return next();
  }

  return c.json({ error: 'unauthorized', message: 'Authentication required' }, 401);
}

/** Require admin role */
export function requireAdmin(c: Context, next: Next) {
  const auth = c.get('auth') as AuthContext;
  if (auth.role !== 'admin') {
    return c.json({ error: 'forbidden', message: 'Admin role required' }, 403);
  }
  return next();
}
