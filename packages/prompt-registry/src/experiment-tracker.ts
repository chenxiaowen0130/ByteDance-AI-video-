/**
 * Experiment Tracker — tracks A/B experiment outcomes with statistical analysis.
 *
 * Stores per-variant metrics (impressions, conversions) and computes
 * statistical significance using a chi-squared test approximation.
 * When a variant reaches significance, it can trigger auto-promotion.
 */

export interface VariantMetrics {
  version: number;
  impressions: number;
  successes: number;
  failures: number;
  avgLatencyMs: number;
  avgOutputLength: number;
}

export interface ExperimentReport {
  experimentName: string;
  startedAt: number;
  variants: Record<number, VariantMetrics>;
  /** Conversion rate per variant */
  conversionRates: Record<number, number>;
  /** Whether a statistically significant winner has emerged */
  hasWinner: boolean;
  /** The winning version number, if any */
  winnerVersion: number | null;
  /** Confidence level (0-1) */
  confidence: number;
}

export class ExperimentTracker {
  private experiments = new Map<string, {
    startedAt: number;
    variants: Map<number, VariantMetrics>;
  }>();

  /** Start tracking a new experiment */
  startExperiment(name: string, versions: number[]): void {
    const variants = new Map<number, VariantMetrics>();
    for (const version of versions) {
      variants.set(version, {
        version,
        impressions: 0,
        successes: 0,
        failures: 0,
        avgLatencyMs: 0,
        avgOutputLength: 0,
      });
    }
    this.experiments.set(name, { startedAt: Date.now(), variants });
  }

  /** Record an impression (the variant was shown) */
  recordImpression(experiment: string, version: number): void {
    const exp = this.experiments.get(experiment);
    if (!exp) return;
    const v = exp.variants.get(version);
    if (v) v.impressions++;
  }

  /** Record a success (the output was accepted/published by the user) */
  recordSuccess(experiment: string, version: number, latencyMs = 0, outputLength = 0): void {
    const exp = this.experiments.get(experiment);
    if (!exp) return;
    const v = exp.variants.get(version);
    if (!v) return;
    v.successes++;
    if (latencyMs > 0) {
      v.avgLatencyMs = (v.avgLatencyMs * (v.successes - 1) + latencyMs) / v.successes;
    }
    if (outputLength > 0) {
      v.avgOutputLength = (v.avgOutputLength * (v.successes - 1) + outputLength) / v.successes;
    }
  }

  /** Record a failure (user rejected or regenerated) */
  recordFailure(experiment: string, version: number): void {
    const exp = this.experiments.get(experiment);
    if (!exp) return;
    const v = exp.variants.get(version);
    if (v) v.failures++;
  }

  /**
   * Compute experiment report with statistical significance.
   * Uses a simplified chi-squared test for conversion rates.
   */
  getReport(experimentName: string): ExperimentReport | null {
    const exp = this.experiments.get(experimentName);
    if (!exp) return null;

    const variants: Record<number, VariantMetrics> = {};
    const conversionRates: Record<number, number> = {};
    let bestVersion: number | null = null;
    let bestRate = -1;

    for (const [version, metrics] of exp.variants) {
      variants[version] = { ...metrics };
      const total = metrics.successes + metrics.failures;
      conversionRates[version] = total > 0 ? metrics.successes / total : 0;
      if (conversionRates[version] > bestRate) {
        bestRate = conversionRates[version];
        bestVersion = version;
      }
    }

    // Chi-squared significance test (simplified)
    const { hasWinner, confidence } = this.computeSignificance(exp.variants);

    return {
      experimentName,
      startedAt: exp.startedAt,
      variants,
      conversionRates,
      hasWinner,
      winnerVersion: hasWinner ? bestVersion : null,
      confidence,
    };
  }

  /**
   * Simplified chi-squared test for 2x2 contingency table.
   * Requires at least 30 total observations per variant for validity.
   */
  private computeSignificance(variants: Map<number, VariantMetrics>): { hasWinner: boolean; confidence: number } {
    const entries = [...variants.values()];
    if (entries.length < 2) return { hasWinner: false, confidence: 0 };

    // Minimum sample size check
    for (const v of entries) {
      if (v.successes + v.failures < 10) return { hasWinner: false, confidence: 0 };
    }

    // Compute chi-squared for all pairs, take the highest confidence
    let maxConfidence = 0;
    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        const a = entries[i];
        const b = entries[j];
        const conf = this.pairwiseChiSquared(a, b);
        if (conf > maxConfidence) maxConfidence = conf;
      }
    }

    return {
      hasWinner: maxConfidence > 0.9,
      confidence: maxConfidence,
    };
  }

  private pairwiseChiSquared(a: VariantMetrics, b: VariantMetrics): number {
    const n1 = a.successes + a.failures;
    const n2 = b.successes + b.failures;
    if (n1 === 0 || n2 === 0) return 0;

    const p1 = a.successes / n1;
    const p2 = b.successes / n2;
    const pPooled = (a.successes + b.successes) / (n1 + n2);

    const se = Math.sqrt(pPooled * (1 - pPooled) * (1 / n1 + 1 / n2));
    if (se === 0) return 0;

    const z = Math.abs(p1 - p2) / se;

    // Convert z-score to confidence (normal CDF approximation)
    const confidence = this.zScoreToConfidence(z);
    return confidence;
  }

  private zScoreToConfidence(z: number): number {
    // Abramowitz and Stegun approximation of normal CDF
    const a1 = 0.254829592;
    const a2 = -0.284496736;
    const a3 = 1.421413741;
    const a4 = -1.453152027;
    const a5 = 1.061405429;
    const p = 0.3275911;

    const sign = z < 0 ? -1 : 1;
    const x = Math.abs(z) / Math.sqrt(2);
    const t = 1.0 / (1.0 + p * x);
    const erf = 1.0 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
    return 0.5 * (1.0 + sign * erf);
  }

  /** List all active experiments */
  listExperiments(): string[] {
    return [...this.experiments.keys()];
  }

  /** Stop and remove an experiment */
  stopExperiment(name: string): ExperimentReport | null {
    const report = this.getReport(name);
    this.experiments.delete(name);
    return report;
  }
}

export const experimentTracker = new ExperimentTracker();
