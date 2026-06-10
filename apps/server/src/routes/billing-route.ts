import { Hono } from 'hono';
import { db, tenants, subscriptions, plans } from 'db';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import { stripeClient } from '../lib/stripe-client';
import { getTenant } from '../lib/tenant-context';

export const billingRoute = new Hono();

// POST /api/billing/create-checkout — Start a subscription
billingRoute.post('/create-checkout', async (c) => {
  const auth = c.get('auth');
  const tenant = getTenant(c);
  if (!auth?.userId || !tenant) {
    return c.json({ error: 'Authentication required' }, 401);
  }

  const body = await c.req.json<{ planId: string }>();
  if (!body.planId) {
    return c.json({ error: 'planId is required' }, 400);
  }

  // Validate plan exists
  const planRows = await db
    .select()
    .from(plans)
    .where(eq(plans.id, body.planId))
    .limit(1);

  if (!planRows[0]) {
    return c.json({ error: 'Invalid plan' }, 400);
  }

  // Don't allow checkout if already on this plan
  if (tenant.plan === body.planId) {
    return c.json({ error: 'Already subscribed to this plan' }, 409);
  }

  // Get user email
  const { users } = await import('db');
  const userRows = await db
    .select({ email: users.email })
    .from(users)
    .where(eq(users.id, auth.userId))
    .limit(1);

  const frontendOrigin = process.env.FRONTEND_ORIGIN || 'http://localhost:3000';

  const result = await stripeClient.createCheckoutSession({
    tenantId: tenant.id,
    userId: auth.userId,
    email: userRows[0]?.email ?? '',
    planId: body.planId,
    successUrl: `${frontendOrigin}/settings/billing?success=true`,
    cancelUrl: `${frontendOrigin}/settings/billing?canceled=true`,
  });

  return c.json({ url: result.url });
});

// POST /api/billing/portal — Customer billing portal
billingRoute.post('/portal', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) {
    return c.json({ error: 'Authentication required' }, 401);
  }

  const frontendOrigin = process.env.FRONTEND_ORIGIN || 'http://localhost:3000';
  const result = await stripeClient.createPortalSession({
    tenantId: tenant.id,
    returnUrl: `${frontendOrigin}/settings/billing`,
  });

  return c.json({ url: result.url });
});

// POST /api/billing/webhook — Stripe webhook handler
billingRoute.post('/webhook', async (c) => {
  const body = await c.req.text();
  const signature = c.req.header('stripe-signature') || '';

  if (!stripeClient.verifyWebhookSignature(body, signature)) {
    return c.json({ error: 'Invalid signature' }, 400);
  }

  let event: { type: string; data: { object: Record<string, unknown> } };
  try {
    event = JSON.parse(body);
  } catch {
    return c.json({ error: 'Invalid payload' }, 400);
  }

  const obj = event.data.object;
  const meta = obj['metadata'] as Record<string, string> | null | undefined;
  const tenantId = meta?.['tenantId'] || obj['client_reference_id'] as string;

  switch (event.type) {
    case 'checkout.session.completed': {
      if (!tenantId) break;
      const subscriptionId = obj['subscription'] as string;
      const planId = meta?.['planId'] || 'plan_pro';

      // Upsert the subscription record — idempotent on Stripe subscription ID
      const subId = randomUUID();
      await db.insert(subscriptions).values({
        id: subId,
        tenantId,
        planId,
        stripeSubscriptionId: subscriptionId,
        status: 'active',
        currentPeriodStart: Date.now(),
        currentPeriodEnd: Date.now() + 30 * 24 * 60 * 60 * 1000,
      } as never).onConflictDoUpdate({
        target: (subscriptions as never as { stripeSubscriptionId: unknown }).stripeSubscriptionId,
        set: { status: 'active', planId, currentPeriodEnd: Date.now() + 30 * 24 * 60 * 60 * 1000, updatedAt: Date.now() } as never,
      } as never);

      // Update tenant plan
      await db.update(tenants)
        .set({ plan: planId, stripeSubscriptionId: subscriptionId, updatedAt: Date.now() } as never)
        .where(eq(tenants.id, tenantId));
      break;
    }

    case 'customer.subscription.deleted': {
      if (!tenantId) break;
      // Downgrade to free
      await db.update(tenants)
        .set({ plan: 'free', stripeSubscriptionId: null, updatedAt: Date.now() } as never)
        .where(eq(tenants.id, tenantId));
      // Only cancel the specific subscription that Stripe reported as deleted
      await db.update(subscriptions)
        .set({ status: 'canceled', updatedAt: Date.now() } as never)
        .where(eq(subscriptions.stripeSubscriptionId, obj.id as string));
      break;
    }

    case 'customer.subscription.updated': {
      if (!tenantId) break;
      const status = obj.status as string;
      await db.update(subscriptions)
        .set({
          status: status as 'active' | 'past_due' | 'canceled',
          currentPeriodEnd: (obj.current_period_end as number) * 1000,
          updatedAt: Date.now(),
        } as never)
        .where(eq(subscriptions.stripeSubscriptionId, obj.id as string));
      break;
    }
  }

  return c.json({ received: true });
});

// GET /api/billing/plans — List available plans
billingRoute.get('/plans', async (c) => {
  const allPlans = await db
    .select()
    .from(plans)
    .where(eq(plans.isActive, true as never));

  return c.json({
    plans: allPlans.map((p) => ({
      ...p,
      features: (() => { try { return JSON.parse(p.features); } catch { return []; } })(),
    })),
  });
});

// GET /api/billing/current — Current subscription info
billingRoute.get('/current', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) {
    return c.json({ error: 'Authentication required' }, 401);
  }

  const subRows = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.tenantId, tenant.id))
    .limit(1);

  const planRows = await db
    .select()
    .from(plans)
    .where(eq(plans.slug, tenant.plan))
    .limit(1);

  return c.json({
    tenant: { id: tenant.id, plan: tenant.plan },
    plan: planRows[0] ? { ...planRows[0], features: (() => { try { return JSON.parse(planRows[0].features); } catch { return []; } })() } : null,
    subscription: subRows[0] ?? null,
  });
});
