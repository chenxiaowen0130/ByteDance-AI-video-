/**
 * Compliance check processor — canonical implementation.
 *
 * Uses LLM for deep compliance review with heuristic fallback on failure.
 * This is the server's full implementation (Zod validation, retry, fallback)
 * extracted for sharing with the worker.
 */

import { db, complianceReviews } from 'db';
import { eq } from 'drizzle-orm';
import { createLLMClient, withRetry, type LLMConfig } from 'agent-core';
import { z } from 'zod';
import type { ComplianceCheckJob } from 'queue';
import { writeTrace } from '../lib/trace';

// ── Zod schemas ─────────────────────────────────────────────

const ComplianceIssueSchema = z.object({
  category: z.enum(['exaggerated_claim', 'prohibited_term', 'platform_policy', 'ip_risk', 'missing_disclaimer']),
  severity: z.enum(['info', 'warning', 'error']),
  field:       z.string().max(500),
  description: z.string().max(1000),
  suggestion:  z.string().max(1000),
});

const LLMComplianceResultSchema = z.object({
  overallStatus: z.enum(['passed', 'flagged', 'blocked']),
  issues: z.array(ComplianceIssueSchema).max(20),
});

const SYSTEM_PROMPT = `你是一个电商视频内容合规审核专家，专注于 TikTok Shop 等跨境电商平台规范。
分析以下剧本内容，检查是否存在合规风险。
重点检查以下五类问题：
1. 夸大宣传（exaggerated_claim）
2. 违禁词（prohibited_term）
3. 平台规范（platform_policy）
4. 知识产权（ip_risk）
5. 缺少声明（missing_disclaimer）`;

// ── Types ───────────────────────────────────────────────────

export interface ComplianceResult {
  overallStatus: 'passed' | 'flagged' | 'blocked';
  issues: Array<{
    category: string;
    severity: string;
    field: string;
    description: string;
    suggestion: string;
  }>;
}

export interface ComplianceProcessorDeps {
  /** Resolves LLM configuration. */
  resolveLLMConfig: (overrides?: Partial<LLMConfig>) => LLMConfig;
  /** Fallback heuristic check when LLM is unavailable. */
  heuristicCheck: (content: string) => ComplianceResult;
  /** Optional: increment a named metric counter. */
  onMetric?: (name: string) => void;
}

export async function processComplianceCheck(
  job: ComplianceCheckJob,
  deps: ComplianceProcessorDeps,
): Promise<void> {
  const t0 = Date.now();

  try {
    await db.update(complianceReviews).set({ status: 'checking' }).where(eq(complianceReviews.id, job.reviewId));

    const cfg = deps.resolveLLMConfig({ maxTokens: 1024, temperature: 0.3 });
    const llm = createLLMClient({ ...cfg, maxTokens: cfg.maxTokens ?? 1024, temperature: cfg.temperature ?? 0.7 });
    const response = await withRetry(
      () => llm.complete({
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: job.scriptContent.slice(0, 4000) },
        ],
        responseFormat: 'json_object',
        temperature: 0.3,
        maxTokens: 1024,
      }),
      { maxRetries: 2, baseDelayMs: 1000 },
    );

    const parsed = LLMComplianceResultSchema.safeParse(JSON.parse(response.content));
    if (!parsed.success) {
      // Fallback to heuristic check when LLM output is malformed
      const fallback = deps.heuristicCheck(job.scriptContent);
      await db.update(complianceReviews).set({
        status: fallback.overallStatus,
        issuesJson: JSON.stringify(fallback.issues),
        checkedAt: Date.now(),
      }).where(eq(complianceReviews.id, job.reviewId));
      deps.onMetric?.('compliance_fallback_heuristic_total');
      await writeTrace(job.reviewId, 'compliance', 'completed', {
        latencyMs: Date.now() - t0,
        outputJson: JSON.stringify({ fallback: true, status: fallback.overallStatus, issueCount: fallback.issues.length }),
      });
      return;
    }

    const result = parsed.data;
    await db.update(complianceReviews).set({
      status: result.overallStatus,
      issuesJson: JSON.stringify(result.issues),
      checkedAt: Date.now(),
    }).where(eq(complianceReviews.id, job.reviewId));

    deps.onMetric?.(result.overallStatus === 'blocked' ? 'compliance_blocked_total' : result.overallStatus === 'flagged' ? 'compliance_flagged_total' : 'review_passed');
    await writeTrace(job.reviewId, 'compliance', 'completed', { latencyMs: Date.now() - t0 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    // Fallback to heuristic check on any error (network, parse, etc.)
    try {
      const fallback = deps.heuristicCheck(job.scriptContent);
      await db.update(complianceReviews).set({
        status: fallback.overallStatus,
        issuesJson: JSON.stringify(fallback.issues),
        checkedAt: Date.now(),
      }).where(eq(complianceReviews.id, job.reviewId));
      deps.onMetric?.('compliance_fallback_heuristic_total');
      await writeTrace(job.reviewId, 'compliance', 'completed', {
        latencyMs: Date.now() - t0,
        errorMessage: message,
        outputJson: JSON.stringify({ fallback: true, status: fallback.overallStatus, issueCount: fallback.issues.length }),
      });
    } catch {
      // Last resort: mark as flagged with the error
      await db.update(complianceReviews).set({
        status: 'flagged',
        issuesJson: JSON.stringify([{ category: 'internal_error', severity: 'error', field: '', description: message, suggestion: '' }]),
        checkedAt: Date.now(),
      }).where(eq(complianceReviews.id, job.reviewId));
      deps.onMetric?.('review_failed');
      await writeTrace(job.reviewId, 'compliance', 'failed', { errorMessage: message });
      throw err;
    }
  }
}
