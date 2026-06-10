/**
 * A/B test routing — assigns traffic to prompt variants based on config.
 *
 * Uses deterministic hashing (userId or projectId) for consistent assignment
 * so the same user always gets the same variant within an experiment.
 */

import { createHash } from 'crypto';
import type { PromptDefinition } from './registry';
import * as metrics from './metrics-stub';

interface ExperimentConfig {
  name: string;
  variants: Array<{
    prompt: PromptDefinition;
    trafficPercent: number;
  }>;
}

class ABTestRouter {
  private experiments = new Map<string, ExperimentConfig>();

  registerExperiment(name: string, variants: PromptDefinition[]): void {
    const totalTraffic = variants.reduce((sum, v) => sum + (v.meta.trafficPercent ?? 0), 0);
    this.experiments.set(name, {
      name,
      variants: variants.map((v) => ({
        prompt: v,
        trafficPercent: (v.meta.trafficPercent ?? 0) / Math.max(totalTraffic, 1),
      })),
    });
  }

  /** Select a variant for the given entity using deterministic hashing */
  selectVariant(experimentName: string, entityId: string): PromptDefinition | null {
    const experiment = this.experiments.get(experimentName);
    if (!experiment || experiment.variants.length === 0) return null;

    const hash = createHash('sha256').update(`${experimentName}:${entityId}`).digest('hex');
    const bucket = parseInt(hash.slice(0, 8), 16) / 0xffffffff;

    let cumulative = 0;
    for (const variant of experiment.variants) {
      cumulative += variant.trafficPercent;
      if (bucket <= cumulative) {
        metrics.inc(`ab_${experimentName}_${variant.prompt.meta.version}_assigned`);
        return variant.prompt;
      }
    }

    return experiment.variants[0].prompt;
  }

  listExperiments(): string[] {
    return [...this.experiments.keys()];
  }
}

export const abTestRouter = new ABTestRouter();
