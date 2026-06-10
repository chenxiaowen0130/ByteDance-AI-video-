import { Hono } from 'hono';
import { db, complianceReviews, scripts } from 'db';
import { and, eq, desc } from 'drizzle-orm';
import { getTenant } from '../lib/tenant-context';
import { randomUUID } from 'crypto';
import * as metrics from '../lib/metrics';
import { enqueueComplianceCheck } from 'queue';

export const complianceRoute = new Hono();

// ── Helpers ───────────────────────────────────────────────────

// ── Types ─────────────────────────────────────────────────────

export type ComplianceCategory =
  | 'exaggerated_claim'   // 夸大宣传
  | 'prohibited_term'     // 违禁词
  | 'platform_policy'     // 平台规范
  | 'ip_risk'             // 知识产权风险
  | 'missing_disclaimer'; // 缺少风险提示

export type ComplianceSeverity = 'info' | 'warning' | 'error';

export interface ComplianceIssue {
  category: ComplianceCategory;
  severity: ComplianceSeverity;
  field: string;       // The problematic text snippet
  description: string; // Chinese explanation
  suggestion: string;  // Chinese fix suggestion
}

interface LLMComplianceResult {
  overallStatus: 'passed' | 'flagged' | 'blocked';
  issues: ComplianceIssue[];
}

const CATEGORY_LABELS: Record<ComplianceCategory, string> = {
  exaggerated_claim: '夸大宣传',
  prohibited_term:   '违禁词',
  platform_policy:   '平台规范',
  ip_risk:           '知识产权',
  missing_disclaimer:'缺少声明',
};

// ── POST /api/compliance/check ────────────────────────────────
// Enqueues an async compliance check; returns 202 immediately.
// Poll GET /api/compliance/:scriptId to retrieve the final result.

complianceRoute.post('/check', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  const { scriptId, scriptContent } = body as {
    scriptId?: string;
    scriptContent?: string;
  };

  if (!scriptId || typeof scriptId !== 'string') {
    return c.json({ error: 'scriptId is required' }, 400);
  }
  if (!scriptContent || typeof scriptContent !== 'string' || scriptContent.trim().length === 0) {
    return c.json({ error: 'scriptContent is required' }, 400);
  }

  // Verify the script belongs to the tenant
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);
  const [script] = await db.select({ id: scripts.id })
    .from(scripts)
    .where(and(eq(scripts.id, scriptId), eq(scripts.tenantId, tenant.id)))
    .limit(1);
  if (!script) return c.json({ error: 'Script not found' }, 404);

  const reviewId = randomUUID();
  await db.insert(complianceReviews).values({
    id: reviewId,
    tenantId: tenant.id,
    scriptId,
    status: 'checking',
    issuesJson: '[]',
  });

  await enqueueComplianceCheck({
    reviewId,
    scriptId,
    scriptContent: scriptContent.slice(0, 4000),
  });

  metrics.inc('compliance_checks_total');

  return c.json({ reviewId, scriptId, status: 'checking' }, 202);
});

// ── (internal helpers kept for heuristic fallback used by compliance-processor) ──
// Note: LLMComplianceResult, ComplianceIssue types and heuristicCheck remain
// in this file so compliance-processor can import them if needed.

// ── GET /api/compliance/:scriptId ─────────────────────────────

complianceRoute.get('/:scriptId', async (c) => {
  const tenant = getTenant(c);
  if (!tenant) return c.json({ error: 'Authentication required' }, 401);
  const { scriptId } = c.req.param();

  // Direct tenant filtering on complianceReviews — no JOIN needed
  const rows = await db
    .select()
    .from(complianceReviews)
    .where(and(eq(complianceReviews.scriptId, scriptId), eq(complianceReviews.tenantId, tenant.id)))
    .orderBy(desc(complianceReviews.createdAt))
    .limit(1);

  if (rows.length === 0) {
    return c.json({ error: 'No review found for this script' }, 404);
  }

  const row = rows[0]!;
  const issues = JSON.parse(row.issuesJson) as ComplianceIssue[];
  return c.json({
    reviewId: row.id,
    scriptId: row.scriptId,
    status: row.status,
    issues,
    categoryLabels: CATEGORY_LABELS,
    checkedAt: row.checkedAt,
    createdAt: row.createdAt,
  });
});

// ── Heuristic fallback ────────────────────────────────────────

export function heuristicCheck(content: string): LLMComplianceResult {
  const issues: ComplianceIssue[] = [];
  const lower = content.toLowerCase();

  const exaggerated = ['全球最好', '全网最低', 'no.1', '100%', '绝对', '最权威', '第一名', '销量冠军'];
  for (const kw of exaggerated) {
    if (lower.includes(kw)) {
      issues.push({
        category: 'exaggerated_claim',
        severity: 'warning',
        field: kw,
        description: `包含绝对化宣传词"${kw}"，可能违反平台广告规范`,
        suggestion: '替换为相对性描述，如"备受好评""热销款"等',
      });
    }
  }

  const prohibited = ['治愈', '根治', '立即治好', '包治百病', '药到病除', '副作用为零', '保证退款'];
  for (const kw of prohibited) {
    if (lower.includes(kw)) {
      issues.push({
        category: 'prohibited_term',
        severity: 'error',
        field: kw,
        description: `包含违禁词"${kw}"，在大多数平台明令禁止`,
        suggestion: '删除或替换为合规表述，避免医疗效果声称',
      });
    }
  }

  const overallStatus = issues.some((i) => i.severity === 'error')
    ? 'blocked'
    : issues.length > 0
    ? 'flagged'
    : 'passed';

  return { overallStatus, issues };
}
