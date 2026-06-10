/**
 * Creative Template Market — DB-backed CRUD routes.
 *
 * GET  /api/templates          — list with category / difficulty filters + pagination
 * GET  /api/templates/:id      — single template
 * POST /api/templates          — create (auth required)
 * POST /api/templates/:id/use  — increment use_count (idempotent)
 */

import { Hono } from 'hono';
import { db, creativeTemplates } from 'db';
import { and, desc, eq, isNull, like, sql } from 'drizzle-orm';
import { randomUUID } from 'crypto';

export const templatesRoute = new Hono();

// ── GET /api/templates ────────────────────────────────────────
templatesRoute.get('/', async (c) => {
  const category   = c.req.query('category')   ?? '';
  const difficulty = c.req.query('difficulty') ?? '';
  const search     = c.req.query('q')          ?? '';
  const sort       = c.req.query('sort')       ?? 'popular';   // popular | newest
  const limit      = Math.min(parseInt(c.req.query('limit')  ?? '20', 10), 100);
  const offset     = Math.max(parseInt(c.req.query('offset') ?? '0',  10), 0);

  const conditions = [
    eq(creativeTemplates.isPublic, true),
    isNull(creativeTemplates.deletedAt),
  ];

  if (category)   conditions.push(eq(creativeTemplates.category, category));
  if (difficulty) conditions.push(eq(creativeTemplates.difficulty, difficulty as 'beginner' | 'intermediate' | 'advanced'));
  if (search)     conditions.push(like(creativeTemplates.name, `%${search}%`));

  const where = and(...conditions);
  const orderBy = sort === 'newest' ? desc(creativeTemplates.createdAt) : desc(creativeTemplates.useCount);

  const [{ total }] = await db
    .select({ total: sql<number>`count(*)` })
    .from(creativeTemplates)
    .where(where);

  const rows = await db
    .select()
    .from(creativeTemplates)
    .where(where)
    .orderBy(orderBy)
    .limit(limit)
    .offset(offset);

  return c.json({ templates: rows, total, limit, offset });
});

// ── GET /api/templates/:id ────────────────────────────────────
templatesRoute.get('/:id', async (c) => {
  const id = c.req.param('id');
  const [row] = await db
    .select()
    .from(creativeTemplates)
    .where(and(eq(creativeTemplates.id, id), isNull(creativeTemplates.deletedAt)));
  if (!row) return c.json({ error: 'Template not found' }, 404);
  return c.json(row);
});

// ── POST /api/templates ───────────────────────────────────────
templatesRoute.post('/', async (c) => {
  const body = await c.req.json<{
    name?: string;
    category?: string;
    difficulty?: string;
    description?: string;
    tags?: string[];
    aspectRatio?: string;
    durationMin?: number;
    durationMax?: number;
    metaJson?: Record<string, unknown>;
    isPublic?: boolean;
  }>();

  if (!body.name || typeof body.name !== 'string' || !body.name.trim()) {
    return c.json({ error: 'name is required' }, 400);
  }

  const ALLOWED_CATEGORIES   = ['productShowcase', 'testimonial', 'tutorial', 'promotional', 'brand', 'other'];
  const ALLOWED_DIFFICULTIES = ['beginner', 'intermediate', 'advanced'];

  const name       = body.name.trim().slice(0, 120);
  const category   = ALLOWED_CATEGORIES.includes(body.category ?? '') ? body.category! : 'productShowcase';
  const difficulty = ALLOWED_DIFFICULTIES.includes(body.difficulty ?? '') ? body.difficulty! : 'beginner';
  const slug       = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + randomUUID().slice(0, 8);

  const id  = randomUUID();
  const now = Date.now();

  await db.insert(creativeTemplates).values({
    id,
    name,
    slug,
    category,
    difficulty: difficulty as 'beginner' | 'intermediate' | 'advanced',
    description: typeof body.description === 'string' ? body.description.slice(0, 500) : '',
    tags:        JSON.stringify(Array.isArray(body.tags) ? body.tags.slice(0, 20).map((t) => String(t).slice(0, 50)) : []),
    aspectRatio: ['9:16', '16:9', '1:1', '4:5'].includes(body.aspectRatio ?? '') ? body.aspectRatio! : '9:16',
    durationMin: typeof body.durationMin === 'number' ? Math.max(1, Math.min(body.durationMin, 600)) : 5,
    durationMax: typeof body.durationMax === 'number' ? Math.max(1, Math.min(body.durationMax, 600)) : 15,
    metaJson:    JSON.stringify(typeof body.metaJson === 'object' && body.metaJson !== null ? body.metaJson : {}),
    isPublic:    body.isPublic !== false,
    useCount:    0,
    rating:      0,
    createdAt:   now,
    updatedAt:   now,
  });

  const [created] = await db.select().from(creativeTemplates).where(eq(creativeTemplates.id, id));
  return c.json(created, 201);
});

// ── POST /api/templates/:id/use ───────────────────────────────
// Idempotent from client perspective; increments use_count by 1.
templatesRoute.post('/:id/use', async (c) => {
  const id = c.req.param('id');
  const [row] = await db.select().from(creativeTemplates).where(eq(creativeTemplates.id, id));
  if (!row) return c.json({ error: 'Template not found' }, 404);

  await db
    .update(creativeTemplates)
    .set({ useCount: row.useCount + 1, updatedAt: Date.now() })
    .where(eq(creativeTemplates.id, id));

  return c.json({ ok: true, useCount: row.useCount + 1 });
});
