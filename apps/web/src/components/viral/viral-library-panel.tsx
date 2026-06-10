'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { viralApi, attributionApi, type ViralTemplateRow } from '../../lib/api';
import { useStudioStore, type ViralHint } from '../../stores/studio-store';

// ── helpers ──────────────────────────────────────────────────────────────────

function parseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const CATEGORIES = [
  { value: '', label: 'All' },
  { value: 'fashion', label: 'Fashion' },
  { value: 'beauty', label: 'Beauty' },
  { value: 'electronics', label: 'Electronics' },
  { value: 'food', label: 'Food & Beverage' },
  { value: 'home', label: 'Home & Living' },
  { value: 'sports', label: 'Sports & Fitness' },
  { value: 'generic', label: 'Generic' },
];

const HOOK_COLORS: Record<string, string> = {
  'problem-solution': 'bg-orange-500/20 text-orange-300',
  'curiosity-gap': 'bg-purple-500/20 text-purple-300',
  'social-proof': 'bg-blue-500/20 text-blue-300',
  'transformation': 'bg-green-500/20 text-green-300',
  'lifestyle-appeal': 'bg-pink-500/20 text-pink-300',
  'before-after': 'bg-yellow-500/20 text-yellow-300',
};

function hookBadge(hookType: string): string {
  return HOOK_COLORS[hookType] ?? 'bg-gray-500/20 text-gray-300';
}

// ── TemplateCard ─────────────────────────────────────────────────────────────

interface TemplateCardProps {
  template: ViralTemplateRow;
  onUse: (template: ViralTemplateRow) => void;
}

function TemplateCard({ template, onUse }: TemplateCardProps) {
  const [expanded, setExpanded] = useState(false);
  const sellingPoints = parseJson<string[]>(template.sellingPoints, []);
  const cameraMotions = parseJson<string[]>(template.cameraMotions, []);
  const sceneBreakdown = parseJson<Array<{ description: string; durationEstimate: number }>>(
    template.sceneBreakdown,
    [],
  );

  return (
    <div className="rounded-lg border border-studio-border bg-studio-surface-2 overflow-hidden">
      {/* header */}
      <div
        className="flex items-start gap-2 p-3 cursor-pointer hover:bg-white/5"
        onClick={() => setExpanded((v) => !v)}
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-medium text-studio-text truncate">{template.title}</span>
            <span className={`text-xs px-1.5 py-0.5 rounded-full ${hookBadge(template.hookType)}`}>
              {template.hookType}
            </span>
          </div>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-xs text-studio-muted">{template.category}</span>
            <span className="text-xs text-studio-muted">·</span>
            <span className="text-xs text-studio-muted">{template.estimatedDuration}s</span>
            <span className="text-xs text-studio-muted">·</span>
            <span className="text-xs text-studio-muted">{sceneBreakdown.length} scenes</span>
          </div>
        </div>
        <span className="text-studio-muted text-xs mt-1">{expanded ? '▲' : '▼'}</span>
      </div>

      {/* expanded details */}
      {expanded && (
        <div className="px-3 pb-3 border-t border-studio-border space-y-3 pt-2">
          {/* style badge */}
          <div>
            <span className="text-xs text-studio-muted uppercase tracking-wide">Style</span>
            <p className="text-xs text-studio-text mt-0.5">{template.style || '—'}</p>
          </div>

          {/* narration pattern */}
          {template.narrationPattern && (
            <div>
              <span className="text-xs text-studio-muted uppercase tracking-wide">叙事结构</span>
              <p className="text-xs text-studio-text mt-0.5 leading-relaxed">
                {template.narrationPattern}
              </p>
            </div>
          )}

          {/* selling points */}
          {sellingPoints.length > 0 && (
            <div>
              <span className="text-xs text-studio-muted uppercase tracking-wide">卖点</span>
              <div className="flex flex-wrap gap-1 mt-1">
                {sellingPoints.map((sp, i) => (
                  <span
                    key={i}
                    className="text-xs bg-studio-accent/20 text-studio-accent px-1.5 py-0.5 rounded"
                  >
                    {sp}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* camera motions */}
          {cameraMotions.length > 0 && (
            <div>
              <span className="text-xs text-studio-muted uppercase tracking-wide">镜头运动</span>
              <div className="flex flex-wrap gap-1 mt-1">
                {cameraMotions.map((cm, i) => (
                  <span
                    key={i}
                    className="text-xs bg-white/10 text-studio-text px-1.5 py-0.5 rounded"
                  >
                    {cm}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* scene breakdown */}
          {sceneBreakdown.length > 0 && (
            <div>
              <span className="text-xs text-studio-muted uppercase tracking-wide">分镜结构</span>
              <ol className="mt-1 space-y-1">
                {sceneBreakdown.map((sc, i) => (
                  <li key={i} className="flex gap-2 text-xs text-studio-text">
                    <span className="text-studio-muted w-4 shrink-0">{i + 1}.</span>
                    <span className="flex-1">{sc.description}</span>
                    <span className="text-studio-muted shrink-0">{sc.durationEstimate}s</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* actions */}
          <button
            onClick={() => onUse(template)}
            className="w-full mt-1 py-1.5 rounded bg-studio-accent hover:bg-studio-accent/80 text-white text-xs font-medium transition-colors"
          >
            ✦ 用此模板生成
          </button>
        </div>
      )}
    </div>
  );
}

// ── AnalyzeForm ───────────────────────────────────────────────────────────────

interface AnalyzeFormProps {
  onSuccess: (template: ViralTemplateRow) => void;
}

function AnalyzeForm({ onSuccess }: AnalyzeFormProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('generic');
  const [sourceDescription, setSourceDescription] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!title.trim() || !sourceDescription.trim()) return;
      setLoading(true);
      setError(null);
      try {
        const template = await viralApi.analyze({
          title: title.trim(),
          category,
          sourceDescription: sourceDescription.trim(),
          sourceUrl: sourceUrl.trim() || undefined,
        });
        setTitle('');
        setSourceDescription('');
        setSourceUrl('');
        onSuccess(template);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to analyze');
      } finally {
        setLoading(false);
      }
    },
    [title, category, sourceDescription, sourceUrl, onSuccess],
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <input
        type="text"
        placeholder="视频标题 *"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        className="w-full px-2 py-1.5 text-xs rounded bg-studio-bg border border-studio-border text-studio-text placeholder:text-studio-muted focus:outline-none focus:border-studio-accent"
      />
      <select
        value={category}
        onChange={(e) => setCategory(e.target.value)}
        className="w-full px-2 py-1.5 text-xs rounded bg-studio-bg border border-studio-border text-studio-text focus:outline-none focus:border-studio-accent"
      >
        {CATEGORIES.filter((c) => c.value).map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </select>
      <textarea
        placeholder="视频内容描述 / 观察记录（Hook 手法、场景节奏、卖点等）*"
        value={sourceDescription}
        onChange={(e) => setSourceDescription(e.target.value)}
        rows={4}
        className="w-full px-2 py-1.5 text-xs rounded bg-studio-bg border border-studio-border text-studio-text placeholder:text-studio-muted resize-none focus:outline-none focus:border-studio-accent"
      />
      <input
        type="url"
        placeholder="原视频 URL（可选，仅作来源备注）"
        value={sourceUrl}
        onChange={(e) => setSourceUrl(e.target.value)}
        className="w-full px-2 py-1.5 text-xs rounded bg-studio-bg border border-studio-border text-studio-text placeholder:text-studio-muted focus:outline-none focus:border-studio-accent"
      />
      {error && <p className="text-xs text-red-400">{error}</p>}
      <button
        type="submit"
        disabled={loading || !title.trim() || !sourceDescription.trim()}
        className="w-full py-2 rounded bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
      >
        {loading ? (
          <>
            <span className="animate-spin">⟳</span> DNA 提取中…
          </>
        ) : (
          '🔥 提取爆款 DNA'
        )}
      </button>
    </form>
  );
}

// ── ViralLibraryPanel ─────────────────────────────────────────────────────────

export function ViralLibraryPanel() {
  const { setViralHint, setActivePanel } = useStudioStore();
  const [templates, setTemplates] = useState<ViralTemplateRow[]>([]);
  const [filterCategory, setFilterCategory] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchTemplates = useCallback(async (category?: string) => {
    try {
      const rows = await viralApi.list(category || undefined);
      setTemplates(rows);
      setLoadError(null);
    } catch {
      setLoadError('无法加载模板库');
    }
  }, []);

  useEffect(() => {
    void fetchTemplates(filterCategory);
  }, [fetchTemplates, filterCategory]);

  const handleAnalyzeSuccess = useCallback(
    (template: ViralTemplateRow) => {
      setTemplates((prev) => [template, ...prev]);
      setShowForm(false);
    },
    [],
  );

  const handleUseTemplate = useCallback(
    (template: ViralTemplateRow) => {
      const hint: ViralHint = {
        templateId: template.id,
        title: template.title,
        hookType: template.hookType,
        style: template.style,
        sellingPoints: parseJson<string[]>(template.sellingPoints, []),
        narrationPattern: template.narrationPattern,
      };
      setViralHint(hint);
      setActivePanel('workflow');
      // Fire attribution event (fire-and-forget)
      attributionApi.logEvent('template_applied', {
        hookType: template.hookType || undefined,
        style: template.style || undefined,
        category: template.category || undefined,
        sellingPointCount: parseJson<string[]>(template.sellingPoints, []).length,
      }).catch(() => {});
    },
    [setViralHint, setActivePanel],
  );

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* header */}
      <div className="px-3 py-2 border-b border-studio-border flex items-center justify-between shrink-0">
        <span className="text-xs font-semibold text-studio-text uppercase tracking-wide">
          🔥 爆款 DNA 库
        </span>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="text-xs px-2 py-1 rounded bg-studio-accent/20 hover:bg-studio-accent/30 text-studio-accent transition-colors"
        >
          {showForm ? '✕ 收起' : '+ 新增分析'}
        </button>
      </div>

      {/* analyze form */}
      {showForm && (
        <div className="px-3 pt-3 pb-2 border-b border-studio-border shrink-0">
          <AnalyzeForm onSuccess={handleAnalyzeSuccess} />
        </div>
      )}

      {/* category filter */}
      <div className="px-3 py-2 border-b border-studio-border shrink-0">
        <div className="flex gap-1 overflow-x-auto pb-1">
          {CATEGORIES.map((c) => (
            <button
              key={c.value}
              onClick={() => setFilterCategory(c.value)}
              className={`shrink-0 text-xs px-2 py-0.5 rounded-full transition-colors ${
                filterCategory === c.value
                  ? 'bg-studio-accent text-white'
                  : 'bg-white/10 text-studio-muted hover:bg-white/20'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* template list */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {loadError && (
          <p className="text-xs text-red-400 text-center py-4">{loadError}</p>
        )}
        {!loadError && templates.length === 0 && (
          <div className="text-center py-8 text-studio-muted">
            <p className="text-2xl mb-2">🎬</p>
            <p className="text-xs">暂无模板，点击「新增分析」提取爆款视频 DNA</p>
          </div>
        )}
        {templates.map((t) => (
          <TemplateCard key={t.id} template={t} onUse={handleUseTemplate} />
        ))}
      </div>

      {/* disclaimer */}
      <div className="px-3 py-1.5 border-t border-studio-border shrink-0">
        <p className="text-xs text-studio-muted/60 leading-relaxed">
          仅保存结构化分析结果，不复制原视频内容。
        </p>
      </div>
    </div>
  );
}
