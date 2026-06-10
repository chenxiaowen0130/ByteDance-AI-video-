/**
 * Stripe client — minimal wrapper for billing operations.
 *
 * Uses the Stripe SDK for Checkout sessions and Customer Portal.
 * In development, falls back to a mock implementation when no
 * STRIPE_SECRET_KEY is configured.
 */

import { db, tenants } from 'db';
import { eq } from 'drizzle-orm';

interface StripeCheckoutParams {
  tenantId: string;
  userId: string;
  email: string;
  planId: string;
  successUrl: string;
  cancelUrl: string;
}

interface StripePortalParams {
  tenantId: string;
  returnUrl: string;
}

interface StripeCheckoutResult {
  url: string;
}

// ── Mock implementation (when Stripe is not configured) ────────

class MockStripeClient {
  async createCheckoutSession(params: StripeCheckoutParams): Promise<StripeCheckoutResult> {
    return {
      url: `${params.successUrl}?session=mock_${params.planId}_${Date.now()}`,
    };
  }

  async createPortalSession(params: StripePortalParams): Promise<StripeCheckoutResult> {
    return {
      url: `${params.returnUrl}?portal=mock_${params.tenantId}`,
    };
  }

  verifyWebhookSignature(_body: string, _signature: string): boolean {
    return true;
  }
}

// ── Real Stripe implementation ──────────────────────────────────

class StripeClient {
  private stripe: unknown;
  private configured = false;

  constructor() {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    if (secretKey) {
      try {
        // Dynamic import to avoid requiring stripe as a hard dependency
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- dynamic import of optional stripe dependency
        const Stripe = require('stripe');
        this.stripe = new Stripe(secretKey);
        this.configured = true;
      } catch {
        // Stripe SDK not installed — use mock
      }
    }
  }

  async createCheckoutSession(params: StripeCheckoutParams): Promise<StripeCheckoutResult> {
    if (!this.configured) {
      return new MockStripeClient().createCheckoutSession(params);
    }

    const stripe = this.stripe as {
      checkout: { sessions: { create: (args: Record<string, unknown>) => Promise<{ url: string | null }> } };
    };

    const priceMap: Record<string, string> = {
      plan_pro: process.env.STRIPE_PRICE_PRO ?? '',
      plan_enterprise: process.env.STRIPE_PRICE_ENTERPRISE ?? '',
    };

    const priceId = priceMap[params.planId] || priceMap.plan_pro;
    if (!priceId) {
      throw new Error(`No Stripe price ID configured for plan '${params.planId}'`);
    }

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customerEmail: params.email,
      clientReferenceId: params.tenantId,
      metadata: { tenantId: params.tenantId, planId: params.planId },
      lineItems: [{
        price: priceId,
        quantity: 1,
      }],
      successUrl: params.successUrl,
      cancelUrl: params.cancelUrl,
    });

    return { url: session.url || params.cancelUrl };
  }

  async createPortalSession(params: StripePortalParams): Promise<StripeCheckoutResult> {
    if (!this.configured) {
      return new MockStripeClient().createPortalSession(params);
    }

    const stripe = this.stripe as {
      billingPortal: { sessions: { create: (args: Record<string, unknown>) => Promise<{ url: string }> } };
    };

    const tenantRows = await db
      .select({ stripeCustomerId: tenants.stripeCustomerId })
      .from(tenants)
      .where(eq(tenants.id, params.tenantId))
      .limit(1);

    const customerId = tenantRows[0]?.stripeCustomerId;
    if (!customerId) {
      throw new Error(`No Stripe customer ID found for tenant ${params.tenantId}`);
    }

    const session = await stripe.billingPortal.sessions.create({
      customer: customerId,
      returnUrl: params.returnUrl,
    });

    return { url: session.url };
  }

  verifyWebhookSignature(body: string, signature: string): boolean {
    if (!this.configured) return true;

    try {
      const stripe = this.stripe as {
        webhooks: { constructEvent: (b: string, s: string, secret: string) => unknown };
      };
      const secret = process.env.STRIPE_WEBHOOK_SECRET || '';
      stripe.webhooks.constructEvent(body, signature, secret);
      return true;
    } catch {
      return false;
    }
  }
}

export const stripeClient = new StripeClient();
