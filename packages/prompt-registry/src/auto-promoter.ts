/**
 * Auto-Promoter — automatically promotes winning A/B test variants.
 *
 * When an experiment reaches statistical significance, the winning variant
 * is promoted to become the default (highest version) for that prompt,
 * and the experiment is closed.
 */

import type { PromptDefinition } from './registry';
import { promptRegistry } from './registry';
import { experimentTracker } from './experiment-tracker';
import * as metrics from './metrics-stub';

export interface PromotionResult {
  experimentName: string;
  promoted: boolean;
  fromVersion: number;
  toVersion: number;
  reason: string;
}

/**
 * Check all active experiments for statistically significant winners.
 * When a winner is found with confidence > threshold, promote it
 * by registering it as the new default version.
 */
export function checkAndPromote(options?: {
  minConfidence?: number;
  minImpressions?: number;
  autoApply?: boolean;
}): PromotionResult[] {
  const minConfidence = options?.minConfidence ?? 0.9;
  const minImpressions = options?.minImpressions ?? 30;
  const autoApply = options?.autoApply ?? false;
  const results: PromotionResult[] = [];

  for (const experimentName of experimentTracker.listExperiments()) {
    const report = experimentTracker.getReport(experimentName);
    if (!report) continue;

    // Check minimum sample size
    let totalImpressions = 0;
    for (const v of Object.values(report.variants)) {
      totalImpressions += v.impressions;
    }

    if (totalImpressions < minImpressions) {
      results.push({
        experimentName,
        promoted: false,
        fromVersion: 0,
        toVersion: 0,
        reason: `Insufficient impressions: ${totalImpressions} < ${minImpressions}`,
      });
      continue;
    }

    if (report.hasWinner && report.winnerVersion !== null && report.confidence >= minConfidence) {
      const winnerVersion = report.winnerVersion;
      const winnerMetrics = report.variants[winnerVersion];
      const bestRate = report.conversionRates[winnerVersion];

      if (autoApply) {
        // Find the winning prompt definition
        const prompts = promptRegistry.getAllVersions(experimentName);
        const winnerPrompt = prompts.find((p) => p.meta.version === winnerVersion);

        if (winnerPrompt) {
          // Promote: register a new version with trafficPercent=100
          promptRegistry.register(
            experimentName,
            { ...winnerPrompt.meta, version: winnerPrompt.meta.version + 100, trafficPercent: 100, experiment: undefined },
            winnerPrompt.template,
            winnerPrompt.raw,
          );
        }

        experimentTracker.stopExperiment(experimentName);
        metrics.inc(`auto_promote_${experimentName}_v${winnerVersion}`);
      }

      results.push({
        experimentName,
        promoted: autoApply,
        fromVersion: 0,
        toVersion: winnerVersion,
        reason: `Winner v${winnerVersion} at ${(bestRate * 100).toFixed(1)}% conversion (confidence: ${(report.confidence * 100).toFixed(1)}%) with ${winnerMetrics?.successes ?? 0} successes / ${totalImpressions} impressions`,
      });
    } else {
      results.push({
        experimentName,
        promoted: false,
        fromVersion: 0,
        toVersion: 0,
        reason: report.hasWinner
          ? `Winner found but confidence too low: ${(report.confidence * 100).toFixed(1)}%`
          : 'No statistically significant winner yet',
      });
    }
  }

  return results;
}

/**
 * Run a "champion/challenger" challenge: compare the current default
 * (latest version) against a challenger prompt. If the challenger wins,
 * promote it automatically.
 */
export function championChallenge(options: {
  promptName: string;
  challenger: PromptDefinition;
  minImpressions?: number;
  minConfidence?: number;
}): void {
  const { promptName, challenger, minImpressions = 100, minConfidence = 0.95 } = options;

  // Register the challenger
  promptRegistry.register(promptName, {
    ...challenger.meta,
    experiment: `champion-challenge-${Date.now()}`,
    trafficPercent: 50,
  }, challenger.template, challenger.raw);

  // Start tracking
  const current = promptRegistry.get(promptName);
  experimentTracker.startExperiment(
    promptName,
    current ? [current.meta.version, challenger.meta.version] : [challenger.meta.version],
  );

  // Schedule a periodic check (in production, this would be a cron job)
  const interval = setInterval(() => {
    const results = checkAndPromote({ minConfidence, minImpressions, autoApply: true });
    const relevant = results.filter((r) => r.experimentName === promptName && r.promoted);
    if (relevant.length > 0) {
      clearInterval(interval);
    }
  }, 60000); // Check every minute

  // Safety: stop checking after 24 hours
  setTimeout(() => clearInterval(interval), 86400000);
}
