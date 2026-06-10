'use client';

import React, { useState, useCallback, useEffect } from 'react';
import { useStudioStore } from '@/stores/studio-store';
import {
  complianceApi,
  type ComplianceReviewResult,
  type ComplianceIssue,
  type ComplianceSeverity,
} from '@/lib/api';

// ── Severity helpers ───────────────────────────────────────────

const SEVERITY_CONFIG: Record<ComplianceSeverity, { label: string; color: string; icon: string }> = {
  error:   { label: '严重',  color: 'text-red-400 bg-red-900/30 border-red-700',    icon: '✖' },
  warning: { label: '警告',  color: 'text-yellow-400 bg-yellow-900/30 border-yellow-700', icon: '⚠' },
  info:    { label: '提示',  color: 'text-blue-400 bg-blue-900/30 border-blue-700', icon: 'ℹ' },
};

const STATUS_CONFIG: Record<
  ComplianceReviewResult['status'],
  { label: string; color: string; icon: string; ring: string }
> = {
  checking: { label: '审核中…', color: 'text-zinc-400',    icon: '⟳',  ring: 'ring-zinc-600' },
  passed:   { label: '合规通过', color: 'text-emerald-400', icon: '✓',  ring: 'ring-emerald-600' },
  flagged:  { label: '存在风险', color: 'text-yellow-400',  icon: '⚠',  ring: 'ring-yellow-600' },
  blocked:  { label: '审核未通过',color: 'text-red-400',    icon: '✖',  ring: 'ring-red-600' },
};

// ── Issue Card ─────────────────────────────────────────────────

function IssueCard({ issue, categoryLabel }: { issue: ComplianceIssue; categoryLabel: string }) {
  const [expanded, setExpanded] = useState(false);
  const cfg = SEVERITY_CONFIG[issue.severity];
  return (
    <div className={`rounded-lg border p-3 space-y-2 ${cfg.color}`}>
      <div className="flex items-start gap-2">
        <span className="mt-0.5 text-sm font-bold">{cfg.icon}</span>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap gap-1 mb-1">
            <span className="text-xs font-semibold px-1.5 py-0.5 rounded bg-zinc-800">{categoryLabel}</span>
            <span className="text-xs font-semibold px-1.5 py-0.5 rounded bg-zinc-800">{cfg.label}</span>
          </div>
          {issue.field && (
            <p className="text-xs font-mono text-zinc-300 bg-zinc-900 rounded px-2 py-1 truncate">
              &ldquo;{issue.field}&rdquo;
            </p>
          )}
          <p className="text-xs text-zinc-300 mt-1">{issue.description}</p>
          <button
            className="text-xs underline opacity-60 hover:opacity-100 mt-0.5"
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? '收起建议' : '查看建议'}
          </button>
          {expanded && (
            <p className="text-xs text-emerald-300 mt-1 border-l-2 border-emerald-600 pl-2">
              {issue.suggestion}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Status Badge ──────────────────────────────────────────────

function StatusBadge({ status }: { status: ComplianceReviewResult['status'] }) {
  const cfg = STATUS_CONFIG[status];
  return (
    <div className={`flex items-center gap-2 px-3 py-2 rounded-lg ring-1 ${cfg.ring} bg-zinc-800/50`}>
      <span className={`text-xl font-bold ${cfg.color}`}>{cfg.icon}</span>
      <span className={`text-sm font-semibold ${cfg.color}`}>{cfg.label}</span>
    </div>
  );
}

// ── Main Panel ─────────────────────────────────────────────────

export function CompliancePanel() {
  const serverScriptId = useStudioStore((s) => s.serverScriptId);
  const script = useStudioStore((s) => s.script);
  const addToast = useStudioStore((s) => s.addToast);

  const [review, setReview] = useState<ComplianceReviewResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Derive script text for submission
  const buildScriptText = useCallback((): string => {
    if (!script) return '';
    const parts: string[] = [];
    if (script.title) parts.push(`标题：${script.title}`);
    if (script.hook) parts.push(`开场钩子：${script.hook}`);
    if (script.body) parts.push(`正文：${script.body}`);
    if (script.callToAction) parts.push(`行动号召：${script.callToAction}`);
    if (Array.isArray(script.scenes)) {
      for (const scene of script.scenes) {
        if (scene.description) parts.push(scene.description);
        if (scene.keyVisual) parts.push(scene.keyVisual);
      }
    }
    return parts.join('\n');
  }, [script]);

  // Fetch existing review on scriptId change
  useEffect(() => {
    if (!serverScriptId) { setReview(null); return; }
    complianceApi.getReview(serverScriptId).then(setReview).catch(() => null);
  }, [serverScriptId]);

  const handleCheck = useCallback(async () => {
    if (!serverScriptId) {
      addToast('请先生成或加载一个剧本', 'warning');
      return;
    }
    const content = buildScriptText();
    if (!content.trim()) {
      addToast('剧本内容为空，无法审核', 'warning');
      return;
    }
    setChecking(true);
    setError(null);
    setReview(null);
    try {
      const result = await complianceApi.checkScript(serverScriptId, content);
      setReview(result);
      if (result.status === 'blocked') {
        addToast('审核未通过，请修改高风险内容后重试', 'error');
      } else if (result.status === 'flagged') {
        addToast(`发现 ${result.issues.length} 个合规风险，建议修改`, 'warning');
      } else {
        addToast('内容合规，可以发布', 'success');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '审核请求失败';
      setError(msg);
      addToast(msg, 'error');
    } finally {
      setChecking(false);
    }
  }, [serverScriptId, buildScriptText, addToast]);

  // ── Render ───────────────────────────────────────────────────

  const issuesByCategory = review
    ? review.issues.reduce<Record<string, ComplianceIssue[]>>((acc, issue) => {
        const label = review.categoryLabels[issue.category] ?? issue.category;
        (acc[label] ??= []).push(issue);
        return acc;
      }, {})
    : {};

  const errorCount   = review?.issues.filter((i) => i.severity === 'error').length ?? 0;
  const warningCount = review?.issues.filter((i) => i.severity === 'warning').length ?? 0;

  return (
    <div className="flex flex-col h-full bg-zinc-900 text-zinc-100">
      {/* Header */}
      <div className="px-4 py-3 border-b border-zinc-700 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold">合规审核</h2>
          <p className="text-xs text-zinc-500 mt-0.5">检测夸大宣传、违禁词、平台规范等风险</p>
        </div>
        <button
          onClick={handleCheck}
          disabled={checking || !serverScriptId}
          className="px-3 py-1.5 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          {checking ? '审核中…' : '立即审核'}
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {!serverScriptId && (
          <div className="text-center text-zinc-500 mt-12">
            <div className="text-3xl mb-2">🛡️</div>
            <p className="text-sm">请先在剧本面板生成或加载剧本</p>
            <p className="text-xs mt-1 text-zinc-600">审核将检查剧本文案的合规性</p>
          </div>
        )}

        {serverScriptId && !review && !checking && !error && (
          <div className="text-center text-zinc-500 mt-12">
            <div className="text-3xl mb-2">🔍</div>
            <p className="text-sm">点击「立即审核」检测剧本合规性</p>
          </div>
        )}

        {error && (
          <div className="rounded-lg bg-red-900/30 border border-red-700 p-3 text-red-400 text-sm">
            {error}
          </div>
        )}

        {review && (
          <>
            {/* Status banner */}
            <StatusBadge status={review.status} />

            {/* Summary counts */}
            {review.issues.length > 0 && (
              <div className="flex gap-3 text-xs">
                {errorCount > 0 && (
                  <span className="px-2 py-1 rounded-md bg-red-900/30 text-red-400 border border-red-700">
                    {errorCount} 严重
                  </span>
                )}
                {warningCount > 0 && (
                  <span className="px-2 py-1 rounded-md bg-yellow-900/30 text-yellow-400 border border-yellow-700">
                    {warningCount} 警告
                  </span>
                )}
                {review.issues.filter((i) => i.severity === 'info').length > 0 && (
                  <span className="px-2 py-1 rounded-md bg-blue-900/30 text-blue-400 border border-blue-700">
                    {review.issues.filter((i) => i.severity === 'info').length} 提示
                  </span>
                )}
              </div>
            )}

            {review.issues.length === 0 && (
              <div className="rounded-lg bg-emerald-900/20 border border-emerald-700 p-4 text-center text-emerald-400 text-sm">
                ✓ 未发现合规问题，内容可以发布
              </div>
            )}

            {/* Issues grouped by category */}
            {Object.entries(issuesByCategory).map(([catLabel, catIssues]) => (
              <div key={catLabel}>
                <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-2">
                  {catLabel}
                </h3>
                <div className="space-y-2">
                  {catIssues.map((issue, idx) => (
                    <IssueCard
                      key={idx}
                      issue={issue}
                      categoryLabel={catLabel}
                    />
                  ))}
                </div>
              </div>
            ))}

            {/* Advice footer */}
            {review.status === 'blocked' && (
              <div className="rounded-lg bg-zinc-800 border border-zinc-600 p-3 text-xs text-zinc-400 space-y-1">
                <p className="font-semibold text-zinc-300">🚫 审核未通过 — 发布前需修改</p>
                <p>请根据以上「严重」类问题修改剧本，然后重新审核。违规内容可能导致视频被下架或账号处罚。</p>
              </div>
            )}
            {review.status === 'flagged' && (
              <div className="rounded-lg bg-zinc-800 border border-zinc-600 p-3 text-xs text-zinc-400 space-y-1">
                <p className="font-semibold text-zinc-300">⚠ 存在风险 — 建议修改</p>
                <p>警告类问题可能影响广告审核通过率，建议修改后再发布。</p>
              </div>
            )}

            {review.checkedAt && (
              <p className="text-xs text-zinc-600 text-right">
                检查于 {new Date(review.checkedAt).toLocaleString('zh-CN')}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
