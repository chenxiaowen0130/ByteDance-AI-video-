/**
 * Creative recommender — biases generation parameters toward historically
 * successful patterns for the same product category.
 */

import { getTopPatterns } from './winning-patterns';

export interface Recommendation {
  hookType?: string;
  style?: string;
  tone?: string;
  durationSeconds?: number;
  /** How much to bias toward this recommendation (0–1) */
  confidence: number;
  basedOn: number; // Sample size
}

/** Sensible defaults used when no historical data exists for a category. */
const DEFAULT_RECOMMENDATIONS: Record<string, Recommendation> = {
  fashion:     { hookType: 'before_after',     style: 'lifestyle',   tone: 'aspirational', durationSeconds: 15, confidence: 0, basedOn: 0 },
  electronics: { hookType: 'feature_demo',     style: 'tech',        tone: 'informative',  durationSeconds: 30, confidence: 0, basedOn: 0 },
  food:        { hookType: 'taste_reveal',     style: 'documentary', tone: 'warm',         durationSeconds: 15, confidence: 0, basedOn: 0 },
  beauty:      { hookType: 'before_after',     style: 'lifestyle',   tone: 'aspirational', durationSeconds: 20, confidence: 0, basedOn: 0 },
  sports:      { hookType: 'challenge',        style: 'action',      tone: 'energetic',    durationSeconds: 15, confidence: 0, basedOn: 0 },
  home:        { hookType: 'problem_solution', style: 'commercial',  tone: 'helpful',      durationSeconds: 20, confidence: 0, basedOn: 0 },
  default:     { hookType: 'problem_solution', style: 'commercial',  tone: 'professional', durationSeconds: 20, confidence: 0, basedOn: 0 },
};

export function recommend(
  category: string,
  minConfidence = 0.3,
): Recommendation[] {
  const top = getTopPatterns(category, 3);
  if (top.length === 0) {
    // Cold-start: return category-specific default with zero confidence
    return [DEFAULT_RECOMMENDATIONS[category.toLowerCase()] ?? DEFAULT_RECOMMENDATIONS.default!];
  }

  const maxScore = top[0].compositeScore;

  return top
    .filter((p) => p.compositeScore / Math.max(maxScore, 0.01) >= minConfidence)
    .map((p) => ({
      hookType: p.hookType,
      style: p.style,
      tone: p.tone,
      durationSeconds: Math.round(p.avgDuration),
      confidence: Math.round((p.compositeScore / Math.max(maxScore, 0.01)) * 100) / 100,
      basedOn: p.sampleSize,
    }));
}

/**
 * Boost hook types toward successful patterns.
 * If a historically successful hook type exists, suggest it.
 */
export function boostHookTypes(
  category: string,
  availableTypes: string[],
): string[] {
  const recs = recommend(category, 0.5);
  const boostedTypes = recs
    .filter((r) => r.hookType)
    .map((r) => r.hookType!);

  // Return boosted types first, then remaining available types
  const rest = availableTypes.filter((t) => !boostedTypes.includes(t));
  return [...boostedTypes, ...rest];
}
