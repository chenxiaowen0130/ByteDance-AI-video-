'use client';

import React, { useState, useCallback, useRef } from 'react';
import { coldStartApi, type ColdStartVariant, type ColdStartBundleResult } from '@/lib/api';
import { useStudioStore } from '@/stores/studio-store';

// ── helpers ──────────────────────────────────────────────────

const HOOK_COLORS: Record<string, string> = {
  'problem-solution':  'bg-orange-500/20 text-orange-300',
  'curiosity-gap':     'bg-purple-500/20 text-purple-300',
  'social-proof':      'bg-blue-500/20 text-blue-300',
  'transformation':    'bg-green-500/20 text-green-300',
  'lifestyle-appeal':  'bg-pink-500/20 text-pink-300',
  'before-after':      'bg-yellow-500/20 text-yellow-300',
};
function hookBadge(h: string) { return HOOK_COLORS[h] ?? 'bg-gray-500/20 text-gray-300'; }

const STYLE_COLORS: Record<string, string> = {
  cinematic:   'bg-indigo-500/20 text-indigo-300',
  commercial:  'bg-cyan-500/20 text-cyan-300',
  documentary: 'bg-teal-500/20 text-teal-300',
  luxury:      'bg-amber-500/20 text-amber-300',
  tech:        'bg-sky-500/20 text-sky-300',
};
function styleBadge(s: string) { return STYLE_COLORS[s] ?? 'bg-gray-500/20 text-gray-300'; }

const CATEGORIES = [
  'generic', 'fashion', 'beauty', 'electronics', 'food', 'home', 'sports',
];

// ── VariantCard ───────────────────────────────────────────────

interface VariantCardProps {
  variant: ColdStartVariant;
  index: number;
  onLoad: (scriptId: string) => void;
}

const VariantCard: React.FC<VariantCardProps> = ({ variant, index, onLoad }) => {
  const isDone = variant.status === 'completed' || variant.status === 'failed';
  const isOk   = variant.status === 'completed';

  return (
    <div className={`rounded-lg border p-3 space-y-2 transition-colors ${
      isOk
        ? 'border-green-700/50 bg-green-900/10'
        : variant.status === 'failed'
        ? 'border-red-700/50 bg-red-900/10'
        : 'border-studio-border bg-studio-surface-2'
    }`}>
      {/* Header */}
      <div className="flex items-center gap-2">
        <span className="text-[10px] font-bold text-studio-muted w-5 shrink-0">V{index + 1}</span>
        <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${hookBadge(variant.hookType)}`}>
          {variant.hookType}
        </span>
        <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${styleBadge(variant.style)}`}>
          {variant.style}
        </span>
        <span className="ml-auto text-[10px] text-studio-muted bg-studio-bg px-1.5 py-0.5 rounded">
          {variant.tone}
        </span>
      </div>

      {/* Focus */}
      <p className="text-[10px] text-studio-muted">
        <span className="text-studio-accent/80">焦点：</span>{variant.promptFocus}
      </p>

      {/* Angle */}
      <p className="text-[10px] text-studio-text/80 leading-relaxed italic">
        "{variant.creativeAngle}"
      </p>

      {/* Status + action */}
      <div className="flex items-center gap-2 pt-1">
        {variant.status === 'generating' || variant.status === 'pending' ? (
          <span className="flex items-center gap-1 text-[10px] text-studio-muted">
            <span className="animate-spin">⟳</span> 生成中…
          </span>
        ) : isOk ? (
          <span className="text-[10px] text-green-400">✓ 已就绪</span>
        ) : (
          <span className="text-[10px] text-red-400">✗ 失败</span>
        )}
        {isOk && (
          <button
            onClick={() => onLoad(variant.scriptId)}
            className="ml-auto text-[10px] px-2 py-1 rounded bg-studio-accent hover:bg-studio-accent/80 text-white transition-colors"
          >
            加载剧本 →
          </button>
        )}
        {isDone && (
          <span className="text-[9px] text-studio-muted ml-auto font-mono">
            {variant.scriptId.slice(0, 8)}
          </span>
        )}
      </div>
    </div>
  );
};

// ── Main panel ───────────────────────────────────────────────

export function ColdStartPanel() {
  const { ensureProjectId, loadScriptById, addToast } = useStudioStore((s) => ({
    ensureProjectId: s.ensureProjectId,
    loadScriptById: s.loadScriptById,
    addToast: s.addToast,
  }));

  // Form state
  const [productTitle,    setProductTitle]    = useState('');
  const [productCategory, setProductCategory] = useState('generic');
  const [targetAudience,  setTargetAudience]  = useState('');
  const [campaignGoal,    setCampaignGoal]    = useState('');
  const [bundleSize,      setBundleSize]      = useState<3 | 4 | 5>(3);

  // Bundle state
  const [submitting,  setSubmitting]  = useState(false);
  const [bundle,      setBundle]      = useState<ColdStartBundleResult | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = useCallback(() => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
  }, []);

  const handleCreate = useCallback(async () => {
    if (!productTitle.trim() || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    setBundle(null);
    stopPolling();

    try {
      const projectId = await ensureProjectId();
      const result = await coldStartApi.createBundle({
        projectId,
        productTitle: productTitle.trim(),
        productCategory,
        targetAudience: targetAudience.trim() || undefined,
        campaignGoal: campaignGoal.trim() || undefined,
        bundleSize,
      });
      setBundle(result);

      // Poll bundle status every 3s until all variants settle
      pollRef.current = setInterval(async () => {
        try {
          const updated = await coldStartApi.getBundleStatus(result.bundleId);
          setBundle(updated);
          const allDone = updated.variants.every(
            (v) => v.status === 'completed' || v.status === 'failed',
          );
          if (allDone) {
            stopPolling();
            const ok = updated.variants.filter((v) => v.status === 'completed').length;
            addToast(`✓ 冷启动包就绪：${ok}/${updated.variants.length} 剧本生成成功`, 'success');
          }
        } catch { /* keep polling */ }
      }, 3000);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to create bundle');
    } finally {
      setSubmitting(false);
    }
  }, [productTitle, productCategory, targetAudience, campaignGoal, bundleSize, submitting, ensureProjectId, stopPolling, addToast]);

  const handleLoad = useCallback(async (scriptId: string) => {
    await loadScriptById(scriptId);
    stopPolling();
  }, [loadScriptById, stopPolling]);

  const completedCount = bundle?.variants.filter((v) => v.status === 'completed').length ?? 0;
  const totalCount     = bundle?.variants.length ?? 0;
  const allDone = bundle != null && bundle.variants.every(
    (v) => v.status === 'completed' || v.status === 'failed',
  );

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="px-3 py-2 border-b border-studio-border shrink-0">
        <h2 className="text-xs font-semibold text-studio-text uppercase tracking-wide">
          🚀 冷启动加速包
        </h2>
        <p className="text-[10px] text-studio-muted mt-0.5">
          一次生成多种创意风格剧本，快速覆盖算法冷启动阶段
        </p>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3">

        {/* Input form */}
        {!bundle && (
          <div className="space-y-2">
            <input
              type="text"
              placeholder="商品名称 *"
              value={productTitle}
              onChange={(e) => setProductTitle(e.target.value)}
              className="w-full px-2 py-1.5 text-xs rounded bg-studio-bg border border-studio-border text-studio-text placeholder:text-studio-muted focus:outline-none focus:border-studio-accent"
            />

            <select
              value={productCategory}
              onChange={(e) => setProductCategory(e.target.value)}
              className="w-full px-2 py-1.5 text-xs rounded bg-studio-bg border border-studio-border text-studio-text focus:outline-none focus:border-studio-accent"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            <input
              type="text"
              placeholder="目标人群（可选，如 '18-30岁女性、护肤爱好者'）"
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value)}
              className="w-full px-2 py-1.5 text-xs rounded bg-studio-bg border border-studio-border text-studio-text placeholder:text-studio-muted focus:outline-none focus:border-studio-accent"
            />

            <textarea
              placeholder="投流目标（可选，如 '提升商品页点击率，促进加购转化'）"
              value={campaignGoal}
              onChange={(e) => setCampaignGoal(e.target.value)}
              rows={3}
              className="w-full px-2 py-1.5 text-xs rounded bg-studio-bg border border-studio-border text-studio-text placeholder:text-studio-muted resize-none focus:outline-none focus:border-studio-accent"
            />

            {/* Bundle size selector */}
            <div>
              <p className="text-[10px] text-studio-muted mb-1">变体数量</p>
              <div className="flex gap-1">
                {([3, 4, 5] as const).map((n) => (
                  <button
                    key={n}
                    onClick={() => setBundleSize(n)}
                    className={`flex-1 py-1.5 text-xs rounded transition-colors font-medium ${
                      bundleSize === n
                        ? 'bg-studio-accent text-white'
                        : 'bg-white/10 text-studio-muted hover:bg-white/20'
                    }`}
                  >
                    {n} 个
                  </button>
                ))}
              </div>
            </div>

            {submitError && <p className="text-xs text-red-400">{submitError}</p>}

            <button
              onClick={handleCreate}
              disabled={submitting || !productTitle.trim()}
              className="w-full py-2 rounded bg-[#e94560] hover:bg-[#e94560]/80 disabled:opacity-40 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
            >
              {submitting ? (
                <><span className="animate-spin">⟳</span> 策略规划中…</>
              ) : (
                '🚀 生成冷启动包'
              )}
            </button>
          </div>
        )}

        {/* Bundle in progress / ready */}
        {bundle && (
          <div className="space-y-3">
            {/* Bundle header */}
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-studio-text">{bundle.productTitle}</p>
                <p className="text-[10px] text-studio-muted mt-0.5">{bundle.campaignGoal}</p>
              </div>
              <div className="text-right">
                <span className={`text-xs font-bold ${
                  allDone ? 'text-green-400' : 'text-yellow-400'
                }`}>
                  {completedCount}/{totalCount} 就绪
                </span>
                {!allDone && (
                  <p className="text-[9px] text-studio-muted">生成中…</p>
                )}
              </div>
            </div>

            {/* Progress bar */}
            <div className="h-1.5 rounded bg-studio-border overflow-hidden">
              <div
                className="h-full bg-studio-accent transition-all duration-500 rounded"
                style={{ width: `${totalCount > 0 ? (completedCount / totalCount) * 100 : 0}%` }}
              />
            </div>

            {/* Variant cards */}
            {bundle.variants.map((v, i) => (
              <VariantCard key={v.scriptId} variant={v} index={i} onLoad={handleLoad} />
            ))}

            {/* Launch instructions (shown when all done) */}
            {allDone && completedCount > 0 && (
              <div className="rounded-lg border border-studio-accent/30 bg-studio-accent/5 p-3 space-y-1.5">
                <p className="text-xs font-semibold text-studio-accent">✓ 冷启动包就绪</p>
                <p className="text-[10px] text-studio-text/80 leading-relaxed">
                  将以上 {completedCount} 个创意素材同时上传至广告平台（TikTok Ads / 巨量引擎），
                  让算法在冷启动阶段快速探索不同受众群体的响应。建议每个素材初始预算相同，
                  运行 24-48h 后根据 CTR/CVR 数据保留最优创意追加预算。
                </p>
              </div>
            )}

            {/* Reset button */}
            <button
              onClick={() => { setBundle(null); stopPolling(); setProductTitle(''); setCampaignGoal(''); setTargetAudience(''); }}
              className="w-full py-1.5 rounded border border-studio-border text-studio-muted hover:text-studio-text text-xs transition-colors"
            >
              + 新建冷启动包
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
