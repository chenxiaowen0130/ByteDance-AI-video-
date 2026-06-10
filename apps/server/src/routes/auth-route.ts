import { Hono } from 'hono';
import { db, users, apiKeys } from 'db';
import { eq } from 'drizzle-orm';
import { createHash, randomUUID, scrypt, timingSafeEqual } from 'crypto';
import { createAccessToken, createRefreshToken, verifyRefreshToken } from '../lib/token-service';
import { authMiddleware } from '../middleware/auth-middleware';

export const authRoute = new Hono();

// GET /api/auth/config — public endpoint, tells the frontend if auth is required
authRoute.get('/config', (c) => {
  const authRequired = process.env.AUTH_REQUIRED === 'true' || process.env.NODE_ENV === 'production';
  const registrationEnabled =
    process.env.REGISTRATION_ENABLED === 'true' || process.env.NODE_ENV !== 'production';
  return c.json({ authRequired, registrationEnabled });
});

async function hashPassword(password: string): Promise<string> {
  const salt = randomUUID();
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, (err, hash) => {
      if (err) reject(err);
      else resolve(`${salt}:${hash.toString('hex')}`);
    });
  });
}

async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const [salt, hash] = storedHash.split(':');
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, (err, computed) => {
      if (err) reject(err);
      else resolve(timingSafeEqual(computed, Buffer.from(hash, 'hex')));
    });
  });
}

// POST /api/auth/register
authRoute.post('/register', async (c) => {
  const registrationEnabled =
    process.env.REGISTRATION_ENABLED === 'true' || process.env.NODE_ENV !== 'production';
  if (!registrationEnabled) {
    return c.json({ error: 'Registration is disabled. Contact your administrator.' }, 403);
  }

  const body = await c.req.json().catch(() => null);
  if (!body?.email || !body?.password) {
    return c.json({ error: 'email and password are required' }, 400);
  }

  const id = randomUUID();
  const now = Date.now();

  try {
    await db.insert(users).values({
      id,
      email: body.email,
      passwordHash: await hashPassword(body.password),
      role: 'member',
      createdAt: now,
      updatedAt: now,
    });
  } catch {
    return c.json({ error: 'User already exists' }, 409);
  }

  return c.json({ id, email: body.email, role: 'member' }, 201);
});

// POST /api/auth/login
authRoute.post('/login', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body?.email || !body?.password) {
    return c.json({ error: 'email and password are required' }, 400);
  }

  const [user] = await db.select().from(users).where(eq(users.email, body.email)).limit(1);
  if (!user || !(await verifyPassword(body.password, user.passwordHash))) {
    return c.json({ error: 'Invalid credentials' }, 401);
  }

  const accessToken = await createAccessToken({
    userId: user.id,
    role: user.role as 'admin' | 'member',
    tenantId: user.tenantId ?? undefined,
    scopes: ['*'],
  });

  const refreshToken = await createRefreshToken(user.id);

  return c.json({
    accessToken,
    refreshToken,
    user: { id: user.id, email: user.email, role: user.role },
  });
});

// POST /api/auth/refresh
authRoute.post('/refresh', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body?.refreshToken) {
    return c.json({ error: 'refreshToken is required' }, 400);
  }

  try {
    const { userId } = await verifyRefreshToken(body.refreshToken);
    const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!user) {
      return c.json({ error: 'User not found' }, 401);
    }

    const accessToken = await createAccessToken({
      userId: user.id,
      role: user.role as 'admin' | 'member',
      tenantId: user.tenantId ?? undefined,
      scopes: ['*'],
    });

    return c.json({ accessToken });
  } catch {
    return c.json({ error: 'Invalid or expired refresh token' }, 401);
  }
});

// POST /api/auth/api-keys
authRoute.post('/api-keys', authMiddleware, async (c) => {
  const auth = c.get('auth');
  const body = await c.req.json().catch(() => null);
  const name = body?.name ?? 'Unnamed key';

  const plainKey = `aigc_${randomUUID().replace(/-/g, '')}`;
  const keyHash = createHash('sha256').update(plainKey).digest('hex');
  const prefix = plainKey.slice(0, 12);

  const id = randomUUID();
  const now = Date.now();

  await db.insert(apiKeys).values({
    id,
    userId: auth.userId,
    name,
    keyHash,
    prefix,
    scopes: JSON.stringify(body?.scopes ?? ['*']),
    expiresAt: body?.expiresAt ?? null,
    createdAt: now,
  });

  return c.json({
    id,
    name,
    key: plainKey,
    prefix,
    createdAt: now,
  }, 201);
});

// PUT /api/auth/change-password — change password for authenticated user
authRoute.put('/change-password', authMiddleware, async (c) => {
  const auth = c.get('auth');
  if (!auth?.userId) return c.json({ error: 'Authentication required' }, 401);

  const body = await c.req.json<{ currentPassword?: string; newPassword?: string }>().catch(() => null);
  if (!body?.currentPassword || !body?.newPassword) {
    return c.json({ error: 'currentPassword and newPassword are required' }, 400);
  }
  if (body.newPassword.length < 8) {
    return c.json({ error: 'New password must be at least 8 characters' }, 400);
  }

  const [user] = await db.select().from(users).where(eq(users.id, auth.userId)).limit(1);
  if (!user) return c.json({ error: 'User not found' }, 404);

  const valid = await verifyPassword(body.currentPassword, user.passwordHash);
  if (!valid) return c.json({ error: 'Current password is incorrect' }, 401);

  const newHash = await hashPassword(body.newPassword);
  await db.update(users)
    .set({ passwordHash: newHash, updatedAt: Date.now() } as never)
    .where(eq(users.id, auth.userId));

  return c.json({ ok: true });
});

// POST /api/auth/onboarding — Complete onboarding and save preferences
authRoute.post('/onboarding', async (c) => {
  const auth = c.get('auth');
  if (!auth?.userId) {
    return c.json({ error: 'Authentication required' }, 401);
  }

  const body = await c.req.json<{
    category?: string;
    productName?: string;
    productDesc?: string;
  }>();

  // Mark onboarding as completed
  await db.update(users)
    .set({ onboardingCompleted: true, updatedAt: Date.now() } as never)
    .where(eq(users.id, auth.userId));

  return c.json({
    success: true,
    category: body.category || null,
    productName: body.productName || null,
  });
});
