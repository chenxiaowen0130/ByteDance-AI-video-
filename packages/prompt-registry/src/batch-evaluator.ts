/**
 * Batch Evaluator — runs evaluation suites across prompt versions.
 *
 * Detects regressions when a new prompt version scores worse than
 * its predecessor on the same test inputs. Designed for CI/CD
 * integration to gate prompt deployments.
 */

import { promptRegistry } from './registry';
import { evaluateOutput, type EvaluationResult } from './evaluator';
import * as metrics from './metrics-stub';

export interface TestCase {
  name: string;
  input: Record<string, string | number>;
  /** Optional expected output for exact-match checks */
  expectedOutput?: string;
  /** Custom thresholds per test case */
  thresholds?: {
    relevance?: number;
    creativity?: number;
    compliance?: number;
    overall?: number;
  };
}

export interface RegressionCheck {
  promptName: string;
  oldVersion: number;
  newVersion: number;
  testCase: string;
  oldScore: number;
  newScore: number;
  delta: number;
  isRegression: boolean;
}

export interface BatchEvaluationReport {
  promptName: string;
  oldVersion: number;
  newVersion: number;
  results: EvaluationResult[];
  regressions: RegressionCheck[];
  /** Whether the new version passes all tests */
  passed: boolean;
  /** Summary message */
  summary: string;
}

/**
 * Run the evaluation suite for a prompt against a set of test cases.
 * Compares old vs new version and reports regressions.
 */
export function runBatchEvaluation(
  promptName: string,
  testCases: TestCase[],
  options?: {
    /** If set, compare against this specific version. Default: previous version. */
    againstVersion?: number;
    /** Overall threshold for passing */
    threshold?: number;
  },
): BatchEvaluationReport | null {
  const versions = promptRegistry.getAllVersions(promptName);
  if (versions.length === 0) return null;

  const newVersion = versions[0]; // Latest
  const oldVersion = options?.againstVersion
    ? versions.find((v) => v.meta.version === options.againstVersion)
    : versions[1]; // Previous

  const threshold = options?.threshold ?? 0.6;
  const results: EvaluationResult[] = [];
  const regressions: RegressionCheck[] = [];

  for (const testCase of testCases) {
    // Resolve variables for both versions
    const newOutput = promptRegistry.resolve(newVersion, testCase.input);
    const oldOutput = oldVersion ? promptRegistry.resolve(oldVersion, testCase.input) : newOutput;

    // Evaluate new version
    const inputText = JSON.stringify(testCase.input);
    const newResult = evaluateOutput(promptName, newVersion.meta.version, inputText, newOutput, threshold);
    results.push(newResult);

    // Compare with old version
    if (oldVersion) {
      const oldResult = evaluateOutput(promptName, oldVersion.meta.version, inputText, oldOutput, threshold);
      const delta = newResult.score.overall - oldResult.score.overall;

      const tcThresholds = testCase.thresholds;
      const isRegression = delta < -0.05 || // Significant drop
        (tcThresholds?.overall && newResult.score.overall < tcThresholds.overall);

      if (isRegression) {
        regressions.push({
          promptName,
          oldVersion: oldVersion.meta.version,
          newVersion: newVersion.meta.version,
          testCase: testCase.name,
          oldScore: oldResult.score.overall,
          newScore: newResult.score.overall,
          delta,
          isRegression: true,
        });
      }
    }
  }

  const avgOverall = results.reduce((s, r) => s + r.score.overall, 0) / Math.max(results.length, 1);
  const passed = regressions.length === 0 && avgOverall >= threshold;

  if (passed) {
    metrics.inc(`eval_${promptName}_passed`);
  } else {
    metrics.inc(`eval_${promptName}_failed`);
  }

  return {
    promptName,
    oldVersion: oldVersion?.meta.version ?? newVersion.meta.version,
    newVersion: newVersion.meta.version,
    results,
    regressions,
    passed,
    summary: passed
      ? `PASSED: v${newVersion.meta.version} (avg ${(avgOverall * 100).toFixed(1)}%) vs v${oldVersion?.meta.version ?? 'N/A'} — no regressions detected`
      : `FAILED: v${newVersion.meta.version} — ${regressions.length} regression(s), avg ${(avgOverall * 100).toFixed(1)}%`,
  };
}

/**
 * Run evaluation for all registered prompts that have multiple versions.
 * Returns a map of prompt name → report.
 */
export function runFullRegressionSuite(testCasesByPrompt: Record<string, TestCase[]>): Record<string, BatchEvaluationReport> {
  const reports: Record<string, BatchEvaluationReport> = {};

  for (const promptName of promptRegistry.list()) {
    const testCases = testCasesByPrompt[promptName];
    if (!testCases || testCases.length === 0) continue;

    const report = runBatchEvaluation(promptName, testCases);
    if (report) {
      reports[promptName] = report;
    }
  }

  return reports;
}
