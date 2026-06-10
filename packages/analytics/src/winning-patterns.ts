/**
 * Winning patterns analysis — aggregates performance data to identify
 * top-performing creative patterns (hook types, styles, durations) by category.
 *
 * Used by the recommender to bias prompt parameters toward historically
 * successful combinations.
 */

export interface PerformanceEvent {
  eventType: 'ctr' | 'conversion' | 'view_duration';
  scriptId: string;
  category: string;
  hookType?: string;
  style?: string;
  tone?: string;
  durationSeconds?: number;
  value: number; // Metric value (CTR as decimal, view_duration in seconds, etc.)
  timestamp: number;
}

interface AggregatedPattern {
  key: string;
  category: string;
  hookType?: string;
  style?: string;
  tone?: string;
  avgDuration: number;
  avgCTR: number;
  avgConversion: number;
  sampleSize: number;
  compositeScore: number;
}

const events: PerformanceEvent[] = [];

export function recordEvent(event: PerformanceEvent): void {
  events.push(event);
  // Keep only recent events (sliding window)
  if (events.length > 10000) {
    events.splice(0, events.length - 10000);
  }
}

export function getTopPatterns(
  category: string,
  k = 5,
): AggregatedPattern[] {
  const categoryEvents = events.filter((e) => e.category === category);
  if (categoryEvents.length === 0) return [];

  // Group by (hookType, style, tone)
  const groups = new Map<string, PerformanceEvent[]>();
  for (const event of categoryEvents) {
    const key = `${event.hookType ?? '*'}|${event.style ?? '*'}|${event.tone ?? '*'}`;
    const group = groups.get(key) ?? [];
    group.push(event);
    groups.set(key, group);
  }

  // Aggregate scores
  const patterns: AggregatedPattern[] = [];
  for (const [key, group] of groups) {
    const ctrEvents = group.filter((e) => e.eventType === 'ctr');
    const convEvents = group.filter((e) => e.eventType === 'conversion');
    const durationEvents = group.filter((e) => e.eventType === 'view_duration');

    const avgCTR = ctrEvents.length > 0 ? ctrEvents.reduce((s, e) => s + e.value, 0) / ctrEvents.length : 0;
    const avgConversion = convEvents.length > 0 ? convEvents.reduce((s, e) => s + e.value, 0) / convEvents.length : 0;
    const avgDuration = durationEvents.length > 0 ? durationEvents.reduce((s, e) => s + e.value, 0) / durationEvents.length : 0;

    const [hookType, style, tone] = key.split('|');

    patterns.push({
      key,
      category,
      hookType: hookType !== '*' ? hookType : undefined,
      style: style !== '*' ? style : undefined,
      tone: tone !== '*' ? tone : undefined,
      avgDuration,
      avgCTR,
      avgConversion,
      sampleSize: group.length,
      compositeScore: avgCTR * 0.5 + avgConversion * 0.3 + Math.min(avgDuration / 30, 1) * 0.2,
    });
  }

  patterns.sort((a, b) => b.compositeScore - a.compositeScore);
  return patterns.slice(0, k);
}

export function clearEvents(): void {
  events.length = 0;
}

/**
 * Bulk-load historical events at startup (e.g. from DB attribution_events rows).
 * Existing in-memory events are preserved; total is capped at 10 000.
 */
export function bulkLoad(incoming: PerformanceEvent[]): void {
  for (const event of incoming) {
    events.push(event);
  }
  // Keep sliding window
  if (events.length > 10000) {
    events.splice(0, events.length - 10000);
  }
}
