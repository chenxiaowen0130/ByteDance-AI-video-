/**
 * JWT token issuance and verification.
 *
 * Issues short-lived access tokens (1 h) and long-lived refresh tokens (30 d).
 * Uses jose for JWT — works in Edge/Node without native crypto dependencies.
 */

import { SignJWT, jwtVerify } from 'jose';
import { randomBytes } from 'crypto';

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('FATAL: JWT_SECRET environment variable is required in production');
    }
    // Use a random per-process secret in dev instead of a hardcoded value
    return new TextEncoder().encode(randomBytes(32).toString('hex'));
  }
  return new TextEncoder().encode(secret);
}

const JWT_SECRET = getJwtSecret();

const ACCESS_TOKEN_TTL = '1h';
const REFRESH_TOKEN_TTL = '30d';

export interface TokenPayload {
  userId: string;
  role: 'admin' | 'member';
  tenantId?: string;
  scopes: string[];
}

export async function createAccessToken(payload: TokenPayload): Promise<string> {
  return new SignJWT({ ...payload, type: 'access' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(ACCESS_TOKEN_TTL)
    .sign(JWT_SECRET);
}

export async function createRefreshToken(userId: string): Promise<string> {
  return new SignJWT({ userId, type: 'refresh' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(REFRESH_TOKEN_TTL)
    .sign(JWT_SECRET);
}

export async function verifyAccessToken(token: string): Promise<TokenPayload> {
  const { payload } = await jwtVerify(token, JWT_SECRET, { algorithms: ['HS256'] });
  if (payload.type !== 'access') {
    throw new Error('Invalid token type');
  }
  // Validate required fields are present (defence against malformed tokens)
  if (!payload.userId || !payload.role || !Array.isArray(payload.scopes)) {
    throw new Error('Malformed token payload');
  }
  return payload as unknown as TokenPayload;
}

export async function verifyRefreshToken(token: string): Promise<{ userId: string }> {
  const { payload } = await jwtVerify(token, JWT_SECRET, { algorithms: ['HS256'] });
  if (payload.type !== 'refresh') {
    throw new Error('Invalid token type');
  }
  if (!payload.userId || typeof payload.userId !== 'string') {
    throw new Error('Malformed token payload');
  }
  return payload as unknown as { userId: string };
}
