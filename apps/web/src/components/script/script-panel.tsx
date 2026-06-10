'use client';

import React, { useState, useCallback, useRef } from 'react';
import { useStudioStore } from '@/stores/studio-store';
import { scriptsApi, attributionApi, type FeedbackAnalysis } from '@/lib/api';

// ── Section helper ────────────────────────────────────────────

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div>
    <h4 className="text-[10px] font-semibold text-studio-muted uppercase tracking-wider mb-1.5">
      {title}
    </h4>
    {children}
  </div>
);

// ── Sentiment badge ───────────────────────────────────────────

const SENTIMENT_STYLE: Record<string, string> = {
  positive: 'bg-green-500/20 text-green-300',
  negative: 'bg-red-500/20 text-red-300',
  neutral: 'bg-gray-500/20 text-gray-300',
  mixed: 'bg-yellow-500/20 text-yellow-300',
};

const SENTIMENT_EMOJI: Record<string, string> = {
  positive: '😊', negative: '😟', neutral: '😐', mixed: '🤔',
};

// ── Feedback Iteration Section ────────────────────────────────

type FeedbackType = 'comments' | 'reviews' | 'danmu' | 'mixed';

const FEEDBACK_TYPES: { value: FeedbackType; label: string }[] = [
  { value: 'comments', label: '视频评论' },
  { value: 'reviews', label: '商品评价' },
  { value: 'danmu', label: '弹幕' },
  { value: 'mixed', label: '混合反馈' },
];

interface FeedbackIterationSectionProps {
  scriptId: string;
}

const FeedbackIterationSection: React.FC<FeedbackIterationSectionProps> = ({ scriptId }) => {
  const loadScriptById = useStudioStore((s) => s.loadScriptById);
  const addToast = useStudioStore((s) => s.addToast);

  const [open, setOpen] = useState(false);
  const [feedbackText, setFeedbackText] = useState('');
  const [feedbackType, setFeedbackType] = useState<FeedbackType>('comments');
  const [iterating, setIterating] = useState(false);
  const [analysis, setAnalysis] = useState<FeedbackAnalysis | null>(null);
  const [iteratedId, setIteratedId] = useState<string | null>(null);
  const [iteratedStatus, setIteratedStatus] = useState<string>('idle');
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = useCallback(() => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
  }, []);

  const handleIterate = useCallback(async () => {
    const lines = feedbackText.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) return;

    setIterating(true);
    setAnalysis(null);
    setIteratedId(null);
    setIteratedStatus('idle');
    stopPolling();

    try {
      const result = await scriptsApi.iterateFromFeedback(scriptId, {
        feedbackItems: lines,
        feedbackType,
      });
      setAnalysis(result.analysis);
      setIteratedId(result.scriptId);
      setIteratedStatus('processing');

      // Fire attribution event (fire-and-forget)
      attributionApi.logEvent('iteration_applied', {
        feedbackType,
        sentiment: result.analysis.overallSentiment,
        painPointCount: result.analysis.painPoints.length,
        wishCount: result.analysis.wishes.length,
      }).catch(() => {});

      // Poll for completion
      pollRef.current = setInterval(async () => {
        try {
          const rec = await scriptsApi.get(result.scriptId);
          if (rec.status === 'completed' || rec.status === 'failed') {
            stopPolling();
            setIteratedStatus(rec.status);
            if (rec.status === 'completed') {
              addToast('✓ 反馈迭代完成，点击"加载新剧本"', 'success');
            } else {
              addToast('Iteration failed on server', 'error');
            }
          }
        } catch {
          // ignore poll errors
        }
      }, 2500);
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Iteration failed', 'error');
    } finally {
      setIterating(false);
    }
  }, [feedbackText, feedbackType, scriptId, stopPolling, addToast]);

  const handleLoad = useCallback(async () => {
    if (!iteratedId) return;
    await loadScriptById(iteratedId);
    setIteratedId(null);
    setIteratedStatus('idle');
    setAnalysis(null);
    setFeedbackText('');
  }, [iteratedId, loadScriptById]);

  const lineCount = feedbackText.split('\n').filter((l) => l.trim()).length;

  return (
    <div className="border-t border-studio-border pt-2 mt-1">
      {/* Toggle header */}
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between py-1 text-left group"
      >
        <span className="text-[10px] font-semibold text-studio-muted group-hover:text-studio-text uppercase tracking-wider flex items-center gap-1.5 transition-colors">
          💬 评论/弹幕二次创作
        </span>
        <span className="text-studio-muted text-xs">{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div className="mt-2 space-y-2">
          {/* Feedback type selector */}
          <div className="flex gap-1">
            {FEEDBACK_TYPES.map((ft) => (
              <button
                key={ft.value}
                onClick={() => setFeedbackType(ft.value)}
                className={`flex-1 py-1 text-[10px] rounded transition-colors ${
                  feedbackType === ft.value
                    ? 'bg-studio-accent text-white'
                    : 'bg-white/10 text-studio-muted hover:bg-white/20'
                }`}
              >
                {ft.label}
              </button>
            ))}
          </div>

          {/* Textarea */}
          <textarea
            value={feedbackText}
            onChange={(e) => setFeedbackText(e.target.value)}
            placeholder={'粘贴用户反馈，每行一条\n例如：\n这个视频开头太慢了\n产品展示不够清晰\n希望有价格信息'}
            rows={6}
            className="w-full px-2 py-1.5 text-xs rounded bg-studio-bg border border-studio-border text-studio-text placeholder-studio-muted resize-none focus:outline-none focus:border-studio-accent"
          />
          <p className="text-[9px] text-studio-muted">已输入 {lineCount} 条反馈</p>

          {/* Iterate button */}
          <button
            onClick={handleIterate}
            disabled={iterating || lineCount === 0}
            className="w-full py-2 rounded bg-blue-700 hover:bg-blue-600 disabled:opacity-40 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
          >
            {iterating ? (
              <><span className="animate-spin">⟳</span> 分析反馈中…</>
            ) : (
              '🔄 分析并迭代剧本'
            )}
          </button>

          {/* Analysis results */}
          {analysis && (
            <div className="space-y-2 pt-1">
              {/* Sentiment */}
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-studio-muted">整体情绪</span>
                <span className={`text-[10px] px-2 py-0.5 rounded-full ${SENTIMENT_STYLE[analysis.overallSentiment] ?? ''}`}>
                  {SENTIMENT_EMOJI[analysis.overallSentiment]} {analysis.overallSentiment}
                </span>
              </div>

              {/* Pain points */}
              {analysis.painPoints.length > 0 && (
                <div>
                  <p className="text-[9px] text-studio-muted uppercase tracking-wide mb-1">😣 痛点</p>
                  <div className="flex flex-wrap gap-1">
                    {analysis.painPoints.map((p, i) => (
                      <span key={i} className="text-[10px] bg-red-900/30 text-red-300 px-1.5 py-0.5 rounded">{p}</span>
                    ))}
                  </div>
                </div>
              )}

              {/* Highlights */}
              {analysis.highlights.length > 0 && (
                <div>
                  <p className="text-[9px] text-studio-muted uppercase tracking-wide mb-1">✨ 亮点</p>
                  <div className="flex flex-wrap gap-1">
                    {analysis.highlights.map((h, i) => (
                      <span key={i} className="text-[10px] bg-green-900/30 text-green-300 px-1.5 py-0.5 rounded">{h}</span>
                    ))}
                  </div>
                </div>
              )}

              {/* Wishes */}
              {analysis.wishes.length > 0 && (
                <div>
                  <p className="text-[9px] text-studio-muted uppercase tracking-wide mb-1">🌟 期望</p>
                  <div className="flex flex-wrap gap-1">
                    {analysis.wishes.map((w, i) => (
                      <span key={i} className="text-[10px] bg-blue-900/30 text-blue-300 px-1.5 py-0.5 rounded">{w}</span>
                    ))}
                  </div>
                </div>
              )}

              {/* Guidance */}
              {analysis.iterationGuidance && (
                <div className="px-2 py-1.5 rounded bg-studio-accent/10 border border-studio-accent/20">
                  <p className="text-[9px] text-studio-muted uppercase tracking-wide mb-0.5">迭代方向</p>
                  <p className="text-[10px] text-studio-text leading-relaxed">{analysis.iterationGuidance}</p>
                </div>
              )}

              {/* Status + load button */}
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-studio-muted flex-1">
                  {iteratedStatus === 'processing' && '⟳ 新剧本生成中…'}
                  {iteratedStatus === 'completed' && '✓ 新剧本已就绪'}
                  {iteratedStatus === 'failed' && '✗ 生成失败'}
                </span>
                {iteratedStatus === 'completed' && (
                  <button
                    onClick={handleLoad}
                    className="px-3 py-1.5 text-[10px] rounded bg-studio-accent hover:bg-studio-accent/80 text-white font-semibold transition-colors"
                  >
                    加载新剧本 →
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ── Main Script Panel ─────────────────────────────────────────

export const ScriptPanel: React.FC = () => {
  const script = useStudioStore((s) => s.script);
  const workflowStatus = useStudioStore((s) => s.workflowStatus);
  const serverScriptId = useStudioStore((s) => s.serverScriptId);
  const saveScriptToServer = useStudioStore((s) => s.saveScriptToServer);
  const regenerateScriptOnServer = useStudioStore((s) => s.regenerateScriptOnServer);

  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  if (workflowStatus === 'generating') {
    return (
      <div className="flex flex-col items-center justify-center h-48 gap-3">
        <div className="w-6 h-6 border-2 border-studio-accent border-t-transparent rounded-full animate-spin" />
        <p className="text-xs text-studio-muted">Generating script...</p>
      </div>
    );
  }

  if (!script) {
    return (
      <div className="flex flex-col items-center justify-center h-48 gap-2 text-center px-4">
        <span className="text-2xl opacity-30">📝</span>
        <p className="text-xs text-studio-muted">
          No script yet. Use the AI panel to generate a video.
        </p>
      </div>
    );
  }

  const fullText = [
    `# ${script.title}`,
    '',
    '## Hook',
    script.hook,
    '',
    '## Body',
    script.body,
    '',
    ...(script.scenes ?? []).flatMap((s) => [
      `### Scene ${s.index + 1}: ${s.title}`,
      s.description,
      s.keyVisual ? `Key visual: ${s.keyVisual}` : '',
      '',
    ]),
    '## Call to Action',
    script.callToAction,
  ]
    .filter((l) => l !== undefined)
    .join('\n');

  const handleCopy = async () => {
    await navigator.clipboard.writeText(fullText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveScriptToServer();
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      await regenerateScriptOnServer();
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <div className="p-3 space-y-3 pb-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-[10px] font-semibold text-studio-muted uppercase tracking-wider">
          Script
        </h3>
        <span className="text-[9px] text-studio-muted px-1.5 py-0.5 rounded bg-studio-bg border border-studio-border">
          {script.tone} · {script.estimatedDuration}s
        </span>
      </div>

      {/* Title card */}
      <div className="px-2.5 py-2 rounded bg-studio-accent/10 border border-studio-accent/30">
        <p className="text-xs font-semibold text-studio-text">{script.title}</p>
      </div>

      {/* Hook */}
      <Section title="Hook">
        <blockquote className="pl-2 border-l-2 border-studio-accent/50">
          <p className="text-[11px] text-studio-text leading-relaxed italic">{script.hook}</p>
        </blockquote>
      </Section>

      {/* Scenes */}
      {script.scenes && script.scenes.length > 0 && (
        <Section title={`Scenes (${script.scenes.length})`}>
          <div className="space-y-1.5">
            {script.scenes.map((scene) => (
              <div
                key={scene.index}
                className="p-2 rounded bg-studio-bg border border-studio-border"
              >
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="text-[9px] px-1 py-0.5 rounded bg-studio-surface text-studio-muted font-bold shrink-0">
                    {scene.index + 1}
                  </span>
                  <span className="text-[11px] font-medium text-studio-text flex-1 truncate">
                    {scene.title}
                  </span>
                  <span className="text-[9px] text-studio-muted shrink-0">
                    {Math.round((scene.estimatedDurationFrames / 30) * 10) / 10}s
                  </span>
                </div>
                <p className="text-[10px] text-studio-muted leading-relaxed">
                  {scene.description}
                </p>
                {scene.keyVisual && (
                  <p className="text-[10px] text-studio-accent mt-1 flex items-center gap-1">
                    <span>👁</span>
                    <span className="italic">{scene.keyVisual}</span>
                  </p>
                )}
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* Body */}
      {script.body && (
        <Section title="Narrative">
          <p className="text-[11px] text-studio-muted leading-relaxed">{script.body}</p>
        </Section>
      )}

      {/* Call to Action */}
      <Section title="Call to Action">
        <div className="px-2 py-1.5 rounded bg-green-900/20 border border-green-700/30">
          <p className="text-[11px] text-green-300 leading-relaxed">{script.callToAction}</p>
        </div>
      </Section>

      {/* Actions */}
      <div className="flex gap-2 pt-1">
        <button
          onClick={handleCopy}
          className="flex-1 py-1.5 text-[11px] rounded border border-studio-border text-studio-muted hover:text-studio-text hover:border-studio-muted transition-colors"
        >
          {copied ? '✓ Copied' : '📋 Copy'}
        </button>
        <button
          onClick={handleSave}
          disabled={saving || regenerating || !!serverScriptId}
          className="flex-1 py-1.5 text-[11px] rounded bg-studio-accent text-white hover:opacity-80 disabled:opacity-40 transition-opacity"
        >
          {saving ? 'Saving…' : serverScriptId ? '✓ Saved' : '☁ Save'}
        </button>
        <button
          onClick={handleRegenerate}
          disabled={saving || regenerating}
          className="flex-1 py-1.5 text-[11px] rounded border border-blue-700/50 text-blue-400 hover:bg-blue-900/30 disabled:opacity-40 transition-colors"
        >
          {regenerating ? 'Regenerating…' : '↻ Regenerate'}
        </button>
      </div>

      {serverScriptId && (
        <p className="text-[9px] text-studio-muted text-center">
          Saved · ID: {serverScriptId.slice(0, 8)}…
        </p>
      )}

      {/* Feedback iteration — only available when script is saved to server */}
      {serverScriptId && (
        <FeedbackIterationSection scriptId={serverScriptId} />
      )}
    </div>
  );
};
