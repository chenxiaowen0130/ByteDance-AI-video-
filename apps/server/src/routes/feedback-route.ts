import { Hono } from 'hono';
import { db, feedbacks } from 'db';
import { eq, desc, sql } from 'drizzle-orm';
import { randomUUID } from 'crypto';

export const feedbackRoute = new Hono();

// POST /api/feedback/rate — Rate a generated video
feedbackRoute.post('/rate', async (c) => {
  const auth = c.get('auth');
  if (!auth?.userId) {
    return c.json({ error: 'Authentication required' }, 401);
  }

  const body = await c.req.json<{
    scriptId: string;
    rating: number;       // 1-5
    reason?: string;      // optional text
    category?: string;    // 'quality', 'relevance', 'speed', 'style', 'voiceover'
  }>();

  if (!body.scriptId || !body.rating) {
    return c.json({ error: 'scriptId and rating are required' }, 400);
  }

  if (body.rating < 1 || body.rating > 5) {
    return c.json({ error: 'Rating must be between 1 and 5' }, 400);
  }

  const id = randomUUID();

  await db.insert(feedbacks).values({
    id,
    scriptId: body.scriptId,
    userId: auth.userId,
    rating: body.rating,
    reason: body.reason ?? null,
    category: body.category ?? null,
    aiPromptUsed: null,
    aiModelUsed: null,
  } as never);

  return c.json({ id, message: 'Feedback recorded' }, 201);
});

// GET /api/feedback/stats?scriptId= — Get feedback stats for a script
feedbackRoute.get('/stats', async (c) => {
  const scriptId = c.req.query('scriptId');
  if (!scriptId) {
    return c.json({ error: 'scriptId query param is required' }, 400);
  }

  const rows = await db
    .select({
      avgRating: sql<number>`AVG(rating)`.mapWith(Number),
      count: sql<number>`COUNT(*)`.mapWith(Number),
    })
    .from(feedbacks)
    .where(eq(feedbacks.scriptId, scriptId));

  return c.json({
    scriptId,
    avgRating: Math.round((rows[0]?.avgRating ?? 0) * 10) / 10,
    count: rows[0]?.count ?? 0,
  });
});

// GET /api/feedback/recent — Get recent feedback for analytics
feedbackRoute.get('/recent', async (c) => {
  const limit = Math.min(parseInt(c.req.query('limit') || '20'), 100);

  const rows = await db
    .select()
    .from(feedbacks)
    .orderBy(desc(feedbacks.createdAt))
    .limit(limit);

  return c.json({ feedbacks: rows });
});
