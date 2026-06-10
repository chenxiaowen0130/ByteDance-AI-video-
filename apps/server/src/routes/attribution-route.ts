import { Hono } from 'hono';
import { db, attributionEvents } from 'db';
import { desc, gte } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import * as metrics from '../lib/metrics';

export const attributionRoute = new Hono();

// ── POST /api/attribution/event ───────────────────────────────
// Body: { eventType: string; factors: Record<string, string | number> }

attributionRoute.post('/event', async (c) => {
  const body = await c.req.json() as {
    eventType: string;
    factors?: Record<string, string | number>;
  };

  const allowedEventTypes = new Set(['template_applied', 'iteration_applied', 'render_completed']);
  const eventType = typeof body.eventType === 'string' ? body.eventType.trim() : '';
  if (!allowedEventTypes.has(eventType)) {
    return c.json({ error: `Invalid eventType: ${eventType}` }, 400);
  }

  // Sanitise factors — allow only safe string/number values
  const rawFactors = typeof body.factors === 'object' && body.factors !== null
    ? body.factors
    : {};
  const sanitisedFactors: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(rawFactors)) {
    if (typeof v === 'string' || typeof v === 'number') {
      sanitisedFactors[k.slice(0, 64)] = typeof v === 'string' ? v.slice(0, 128) : v;
    }
  }

  const id = randomUUID();
  await db.insert(attributionEvents).values({
    id,
    eventType,
    factors: JSON.stringify(sanitisedFactors),
  });

  metrics.inc('attribution_events_total');
  return c.json({ ok: true, id }, 201);
});

// ── GET /api/attribution/summary ─────────────────────────────
// Query: windowDays? (default 30)
// Response: { dimensions, totalEvents, lastUpdatedAt }

attributionRoute.get('/summary', async (c) => {
  const windowDays = Math.min(
    90,
    Math.max(1, parseInt(c.req.query('windowDays') ?? '30', 10) || 30),
  );
  const since = Date.now() - windowDays * 24 * 3600_000;

  const events = await db
    .select()
    .from(attributionEvents)
    .where(gte(attributionEvents.createdAt, since))
    .orderBy(desc(attributionEvents.createdAt))
    .limit(2000);

  // Aggregate: dimension → value → eventType → count
  const dimensionMap = new Map<string, Map<string, Map<string, number>>>();

  for (const ev of events) {
    let factors: Record<string, unknown>;
    try {
      factors = JSON.parse(ev.factors) as Record<string, unknown>;
    } catch {
      continue;
    }

    for (const [key, rawVal] of Object.entries(factors)) {
      if (rawVal === undefined || rawVal === null || rawVal === '') continue;
      const val = String(rawVal);

      if (!dimensionMap.has(key)) dimensionMap.set(key, new Map());
      const valMap = dimensionMap.get(key)!;
      if (!valMap.has(val)) valMap.set(val, new Map());
      const eventMap = valMap.get(val)!;
      eventMap.set(ev.eventType, (eventMap.get(ev.eventType) ?? 0) + 1);
    }
  }

  const dimensions = Array.from(dimensionMap.entries())
    .map(([key, valMap]) => ({
      key,
      values: Array.from(valMap.entries())
        .map(([value, eventMap]) => {
          const byEvent = Object.fromEntries(eventMap.entries()) as Record<string, number>;
          const total = Array.from(eventMap.values()).reduce((a, b) => a + b, 0);
          return { value, total, byEvent };
        })
        .sort((a, b) => b.total - a.total),
    }));

  return c.json({
    dimensions,
    totalEvents: events.length,
    lastUpdatedAt: events.length > 0 ? events[0]!.createdAt : null,
    windowDays,
  });
});
