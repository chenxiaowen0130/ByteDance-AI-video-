import { Hono } from 'hono';
import { db, users, tenants, subscriptions, feedbacks, renderJobs } from 'db';
import { eq, sql, desc, count } from 'drizzle-orm';

export const adminRoute = new Hono();

// All admin routes require admin role
adminRoute.use('*', async (c, next) => {
  const auth = c.get('auth');
  if (!auth || auth.role !== 'admin') {
    return c.json({ error: 'Admin access required' }, 403);
  }
  await next();
});

// GET /api/admin/dashboard — Admin dashboard stats
adminRoute.get('/dashboard', async (c) => {
  const [userCount] = await db.select({ count: count() }).from(users);
  const [videoCount] = await db.select({ count: count() }).from(renderJobs);
  const [feedbackCount] = await db.select({ count: count() }).from(feedbacks);

  const [avgRating] = await db
    .select({ avg: sql<number>`COALESCE(AVG(rating), 0)`.mapWith(Number) })
    .from(feedbacks);

  const [activeSubs] = await db
    .select({ count: count() })
    .from(subscriptions)
    .where(eq(subscriptions.status, 'active'));

  const [mrr] = await db
    .select({ total: sql<number>`COALESCE(SUM(price_monthly), 0)`.mapWith(Number) })
    .from(subscriptions)
    .innerJoin(sql`plans`, eq(subscriptions.planId, sql`plans.id`))
    .where(eq(subscriptions.status, 'active'));

  const recentFeedback = await db
    .select()
    .from(feedbacks)
    .orderBy(desc(feedbacks.createdAt))
    .limit(20);

  return c.json({
    totalUsers: userCount?.count ?? 0,
    totalVideos: videoCount?.count ?? 0,
    avgRating: Math.round((avgRating?.avg ?? 0) * 10) / 10,
    totalFeedback: feedbackCount?.count ?? 0,
    mrr: mrr?.total ?? 0,
    activeSubscriptions: activeSubs?.count ?? 0,
    recentFeedback,
  });
});

// GET /api/admin/users — List users
adminRoute.get('/users', async (c) => {
  const page = Math.max(1, parseInt(c.req.query('page') || '1'));
  const pageSize = Math.min(50, parseInt(c.req.query('pageSize') || '20'));

  const allUsers = await db
    .select({
      id: users.id,
      email: users.email,
      role: users.role,
      tenantId: users.tenantId,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(desc(users.createdAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  return c.json({ users: allUsers, page, pageSize });
});

// GET /api/admin/tenants — List tenants
adminRoute.get('/tenants', async (c) => {
  const allTenants = await db
    .select()
    .from(tenants)
    .orderBy(desc(tenants.createdAt))
    .limit(50);

  return c.json({ tenants: allTenants });
});
