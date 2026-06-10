import { Hono } from 'hono';
import { db, users, teamInvitations } from 'db';
import { eq, and } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import { authMiddleware } from '../middleware/auth-middleware';

export const teamRoute = new Hono();

teamRoute.use('*', authMiddleware);

// GET /api/team/members — list members in this tenant
teamRoute.get('/members', async (c) => {
  const tenant = c.get('tenant');
  if (!tenant) return c.json({ error: 'No tenant context' }, 400);

  const members = await db
    .select({ id: users.id, email: users.email, role: users.role, createdAt: users.createdAt })
    .from(users)
    .where(eq(users.tenantId, tenant.id))
    .limit(100);

  return c.json({ members });
});

// GET /api/team/invitations — list pending invitations
teamRoute.get('/invitations', async (c) => {
  const tenant = c.get('tenant');
  if (!tenant) return c.json({ error: 'No tenant context' }, 400);

  const invitations = await db
    .select()
    .from(teamInvitations)
    .where(
      and(
        eq(teamInvitations.tenantId, tenant.id),
        eq(teamInvitations.status, 'pending'),
      ),
    )
    .limit(50);

  return c.json({ invitations });
});

// POST /api/team/invite — invite a user to this tenant (admin only)
teamRoute.post('/invite', async (c) => {
  const auth = c.get('auth');
  const tenant = c.get('tenant');
  if (!auth?.userId || !tenant) return c.json({ error: 'Authentication required' }, 401);

  // Only admins can invite members
  if (auth.role !== 'admin') return c.json({ error: 'Only admins can invite members' }, 403);

  const body = await c.req.json<{ email?: string; role?: 'admin' | 'member' }>().catch(() => null);
  if (!body?.email) return c.json({ error: 'email is required' }, 400);

  // Normalise and validate email
  const email = body.email.toLowerCase().trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return c.json({ error: 'Invalid email address' }, 400);
  }

  const role = body.role === 'admin' ? 'admin' : 'member';

  // Check for existing pending invite
  const [existing] = await db
    .select({ id: teamInvitations.id })
    .from(teamInvitations)
    .where(
      and(
        eq(teamInvitations.tenantId, tenant.id),
        eq(teamInvitations.email, email),
        eq(teamInvitations.status, 'pending'),
      ),
    )
    .limit(1);

  if (existing) {
    return c.json({ error: 'An invitation for this email is already pending' }, 409);
  }

  const id = randomUUID();
  const now = Date.now();
  const expiresAt = now + 7 * 24 * 60 * 60 * 1000; // 7 days

  await db.insert(teamInvitations).values({
    id,
    tenantId: tenant.id,
    email,
    role,
    invitedBy: auth.userId,
    status: 'pending',
    expiresAt,
    createdAt: now,
  });

  return c.json({ id, email, role, expiresAt, createdAt: now }, 201);
});

// DELETE /api/team/invitations/:id — cancel a pending invitation
teamRoute.delete('/invitations/:id', async (c) => {
  const auth = c.get('auth');
  const tenant = c.get('tenant');
  if (!auth?.userId || !tenant) return c.json({ error: 'Authentication required' }, 401);

  const invitationId = c.req.param('id');

  const [inv] = await db
    .select()
    .from(teamInvitations)
    .where(
      and(eq(teamInvitations.id, invitationId), eq(teamInvitations.tenantId, tenant.id)),
    )
    .limit(1);

  if (!inv) return c.json({ error: 'Invitation not found' }, 404);

  // Only the inviter or an admin can cancel the invitation
  if (auth.role !== 'admin' && inv.invitedBy !== auth.userId) {
    return c.json({ error: 'Only the inviter or an admin can cancel this invitation' }, 403);
  }

  await db
    .update(teamInvitations)
    .set({ status: 'expired' } as never)
    .where(eq(teamInvitations.id, invitationId));

  return c.json({ ok: true });
});
