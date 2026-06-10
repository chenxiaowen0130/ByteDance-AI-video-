import { Hono } from 'hono';
import { db } from 'db';
import { projects } from 'db';
import { and, eq, isNull } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import { getTenant } from '../lib/tenant-context';

export const projectsRoute = new Hono();

// GET /api/projects?limit=20&offset=0
projectsRoute.get('/', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);

  const limit = Math.min(parseInt(c.req.query('limit') ?? '20', 10) || 20, 200);
  const offset = parseInt(c.req.query('offset') ?? '0', 10) || 0;
  const all = await db
    .select()
    .from(projects)
    .where(and(eq(projects.tenantId, tenant.id), isNull(projects.deletedAt)))
    .orderBy(projects.updatedAt)
    .limit(limit)
    .offset(offset);
  return c.json({ projects: all, limit, offset });
});

// POST /api/projects
projectsRoute.post('/', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);

  const body = await c.req.json<{
    name?: string;
    productTitle?: string;
    productUrl?: string;
    productCategory?: string;
  }>();

  const id = randomUUID();
  const now = Date.now();

  await db.insert(projects).values({
    id,
    tenantId: tenant.id,
    name: body.name ?? 'Untitled Project',
    productTitle: body.productTitle ?? '',
    productUrl: body.productUrl ?? '',
    productCategory: body.productCategory ?? 'generic',
    createdAt: now,
    updatedAt: now,
  });

  const [project] = await db.select().from(projects).where(eq(projects.id, id));
  return c.json(project, 201);
});

// GET /api/projects/:id
projectsRoute.get('/:id', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);

  const id = c.req.param('id');
  const [project] = await db.select().from(projects)
    .where(and(eq(projects.id, id), eq(projects.tenantId, tenant.id), isNull(projects.deletedAt)));
  if (!project) return c.json({ error: 'Project not found' }, 404);
  return c.json(project);
});

// PUT /api/projects/:id
projectsRoute.put('/:id', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);

  const id = c.req.param('id');
  const body = await c.req.json<{ name?: string; productTitle?: string; productUrl?: string }>();

  const [existing] = await db.select({ id: projects.id }).from(projects)
    .where(and(eq(projects.id, id), eq(projects.tenantId, tenant.id), isNull(projects.deletedAt)));
  if (!existing) return c.json({ error: 'Project not found' }, 404);

  await db
    .update(projects)
    .set({ ...body, updatedAt: Date.now() })
    .where(eq(projects.id, id));

  const [project] = await db.select().from(projects).where(eq(projects.id, id));
  return c.json(project);
});

// DELETE /api/projects/:id — soft-delete
projectsRoute.delete('/:id', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);

  const id = c.req.param('id');
  const [existing] = await db.select({ id: projects.id }).from(projects)
    .where(and(eq(projects.id, id), eq(projects.tenantId, tenant.id), isNull(projects.deletedAt)));
  if (!existing) return c.json({ error: 'Project not found' }, 404);

  await db.update(projects).set({ deletedAt: Date.now() } as never).where(eq(projects.id, id));
  return c.json({ ok: true });
});
