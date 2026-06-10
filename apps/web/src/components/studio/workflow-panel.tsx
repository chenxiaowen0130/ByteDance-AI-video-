'use client';

import React from 'react';
import { useStudioStore } from '@/stores/studio-store';
import { abApi, scriptsApi, reviewApi, renderApi, type ReviewResult, type ServerScript, API_BASE } from '@/lib/api';

const PRODUCT_CATEGORIES = [
  'generic', 'fashion', 'electronics', 'beauty', 'food', 'home', 'sports', 'travel',
] as const;

const TONES = ['professional', 'playful', 'luxury', 'energetic', 'emotional'] as const;
const DURATIONS = [10, 15, 30] as const;
const STYLE_PRESETS = ['commercial', 'cinematic', 'documentary', 'social-media'] as const;

// ── Pipeline step visualizer ──────────────────────────────────

const PIPELINE_STEPS = [
  'Script',
  'Storyboard',
  'Composition',
  'Plan',
  'Execute',
] as const;

const PipelineView: React.FC<{ isGenerating: boolean; workflowStatus: string }> = ({
  isGenerating,
  workflowStatus,
}) => {
  // Derive approximate progress step from isGenerating/status
  const activeStep =
    workflowStatus === 'idle'
      ? -1
      : workflowStatus === 'completed'
        ? PIPELINE_STEPS.length
        : workflowStatus === 'failed'
          ? -2
          : 2; // mid-flight: show up to Composition in progress

  return (
    <div className="flex items-center gap-1 py-1">
      {PIPELINE_STEPS.map((step, i) => {
        const done = activeStep >= PIPELINE_STEPS.length || (activeStep !== -1 && activeStep !== -2 && i < activeStep);
        const active = isGenerating && i === Math.min(activeStep, PIPELINE_STEPS.length - 1);
        const failed = workflowStatus === 'failed' && i === activeStep && activeStep >= 0;

        return (
          <React.Fragment key={step}>
            <div className="flex flex-col items-center gap-0.5">
              <div
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold border transition-colors ${
                  done
                    ? 'bg-green-700 border-green-500 text-green-100'
                    : active
                      ? 'bg-yellow-700 border-yellow-400 text-yellow-100 animate-pulse'
                      : failed
                        ? 'bg-red-700 border-red-500 text-red-100'
                        : 'bg-[#1a1a2e] border-[#2a2a4a] text-[#8888aa]'
                }`}
              >
                {done ? '✓' : failed ? '✕' : i + 1}
              </div>
              <span className="text-[8px] text-[#8888aa] leading-none">{step}</span>
            </div>
            {i < PIPELINE_STEPS.length - 1 && (
              <div className={`flex-1 h-px mt-[-8px] ${done ? 'bg-green-700' : 'bg-[#2a2a4a]'}`} />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
};

// ── A/B Compare result viewer ─────────────────────────────────

interface VariantRenderState {
  status: 'idle' | 'queued' | 'running' | 'completed' | 'failed';
  progress: number;   // 0‒1
  url: string | null; // publicUrl on completion
}

const IDLE_RENDER: VariantRenderState = { status: 'idle', progress: 0, url: null };

const ABResultView: React.FC<{
  idA: string;
  styleA: string;
  idB: string;
  styleB: string;
  onClose: () => void;
  onSelect: (scriptId: string) => void;
}> = ({ idA, styleA, idB, styleB, onClose, onSelect }) => {
  const [scriptA, setScriptA] = React.useState<ServerScript | null>(null);
  const [scriptB, setScriptB] = React.useState<ServerScript | null>(null);
  const [reviewA, setReviewA] = React.useState<ReviewResult | null>(null);
  const [reviewB, setReviewB] = React.useState<ReviewResult | null>(null);
  const [renderA, setRenderA] = React.useState<VariantRenderState>(IDLE_RENDER);
  const [renderB, setRenderB] = React.useState<VariantRenderState>(IDLE_RENDER);

  // Poll both scripts until completed/failed, then auto-trigger review
  React.useEffect(() => {
    let alive = true;
    const poll = async () => {
      const [a, b] = await Promise.all([scriptsApi.get(idA), scriptsApi.get(idB)]);
      if (!alive) return;
      setScriptA(a);
      setScriptB(b);
      if (a.status === 'completed') {
        reviewApi.review(idA).then((r) => alive && setReviewA(r)).catch(() => {});
      }
      if (b.status === 'completed') {
        reviewApi.review(idB).then((r) => alive && setReviewB(r)).catch(() => {});
      }
      if (a.status === 'generating' || b.status === 'generating') {
        setTimeout(poll, 2500);
      }
    };
    poll().catch(() => {});
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idA, idB]);

  /** Kick off a render job for a completed variant, track SSE progress */
  const handleRender = async (which: 'A' | 'B', script: ServerScript) => {
    if (!script.compositionsJson) return;
    let compositions: unknown[];
    try {
      compositions = JSON.parse(script.compositionsJson) as unknown[];
    } catch { return; }
    if (!compositions[0]) return;

    const setState = which === 'A' ? setRenderA : setRenderB;
    setState({ status: 'queued', progress: 0, url: null });

    try {
      const { id: jobId } = await renderApi.startRender({
        projectId: script.projectId,
        composition: compositions[0],
        scriptId: script.id,
      });
      setState({ status: 'running', progress: 0.05, url: null });

      const es = renderApi.streamProgress(jobId);
      es.onmessage = (evt: MessageEvent<string>) => {
        try {
          const data = JSON.parse(evt.data) as { status?: string; progress?: number; publicUrl?: string };
          if (data.status === 'completed') {
            setState({ status: 'completed', progress: 1, url: data.publicUrl ?? null });
            es.close();
          } else if (data.status === 'failed') {
            setState((prev) => ({ ...prev, status: 'failed' }));
            es.close();
          } else if (typeof data.progress === 'number') {
            setState((prev) => ({ ...prev, progress: (data.progress as number) / 100 }));
          }
        } catch { /* skip bad frames */ }
      };
      es.onerror = () => { setState((prev) => ({ ...prev, status: 'failed' })); es.close(); };
    } catch {
      setState((prev) => ({ ...prev, status: 'failed' }));
    }
  };

  const renderVariantCard = (
    label: 'A' | 'B',
    style: string,
    script: ServerScript | null,
    review: ReviewResult | null,
    id: string,
    renderState: VariantRenderState,
  ) => {
    // Parse storyboard scenes for preview
    let scenes: Array<{ title?: string; description?: string }> = [];
    if (script?.storyboardJson) {
      try {
        const sb = JSON.parse(script.storyboardJson) as { scenes?: Array<{ title?: string; description?: string }> };
        scenes = sb.scenes ?? [];
      } catch { /* ignore */ }
    }

    // Parse hook/CTA from scriptJson
    let hook = '';
    let cta = '';
    if (script?.scriptJson) {
      try {
        const s = JSON.parse(script.scriptJson) as { hook?: string; callToAction?: string };
        hook = s.hook ?? '';
        cta = s.callToAction ?? '';
      } catch { /* ignore */ }
    }

    const isRendering = renderState.status === 'queued' || renderState.status === 'running';
    const renderDone = renderState.status === 'completed';
    const renderFailed = renderState.status === 'failed';

    return (
      <div className="flex-1 min-w-0 flex flex-col gap-2 p-3 rounded-lg border border-[#2a2a4a] bg-[#16213e]">
        {/* Header */}
        <div className="flex items-center justify-between shrink-0">
          <span className="text-[11px] font-bold text-studio-text">Variant {label}</span>
          <span className="text-[9px] px-1.5 py-0.5 rounded bg-studio-accent/20 text-studio-accent capitalize">{style}</span>
        </div>

        {/* Loading / failed guard */}
        {!script || script.status === 'generating' ? (
          <p className="text-[10px] text-studio-muted animate-pulse flex-1">Generating…</p>
        ) : script.status === 'failed' ? (
          <p className="text-[10px] text-red-400 flex-1">Generation failed ✕</p>
        ) : (
          <>
            {/* Compliance badge */}
            {review && (
              <div className={`shrink-0 text-[9px] px-1.5 py-0.5 rounded ${review.passed ? 'bg-green-900/30 text-green-300' : 'bg-red-900/30 text-red-300'}`}>
                {review.passed ? '✓ Approved' : `⚠ ${review.issues.slice(0, 2).join(' · ')}`}
              </div>
            )}

            {/* Hook + CTA */}
            {hook && (
              <div className="shrink-0 space-y-0.5">
                <p className="text-[9px] text-studio-muted">Hook</p>
                <p className="text-[10px] text-studio-text italic line-clamp-2">"{hook}"</p>
              </div>
            )}
            {cta && (
              <div className="shrink-0 space-y-0.5">
                <p className="text-[9px] text-studio-muted">CTA</p>
                <p className="text-[10px] text-studio-text line-clamp-1">{cta}</p>
              </div>
            )}

            {/* Storyboard scene list */}
            {scenes.length > 0 && (
              <div className="shrink-0 space-y-1">
                <p className="text-[9px] text-studio-muted">{scenes.length} Scene{scenes.length !== 1 ? 's' : ''}</p>
                <div className="space-y-1 max-h-28 overflow-y-auto pr-0.5">
                  {scenes.map((sc, i) => (
                    <div key={i} className="flex gap-1.5 text-[9px]">
                      <span className="shrink-0 w-4 h-4 rounded-sm bg-studio-accent/20 text-studio-accent flex items-center justify-center font-bold leading-none">
                        {i + 1}
                      </span>
                      <span className="text-studio-text truncate">{sc.title ?? `Scene ${i + 1}`}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Render controls */}
            <div className="shrink-0 space-y-1.5 mt-auto pt-1">
              {/* Progress bar */}
              {(isRendering || renderDone || renderFailed) && (
                <div className="space-y-0.5">
                  <div className="flex justify-between text-[9px] text-studio-muted">
                    <span>{isRendering ? 'Rendering…' : renderDone ? 'Complete' : 'Failed'}</span>
                    {isRendering && <span>{Math.round(renderState.progress * 100)}%</span>}
                  </div>
                  <div className="h-1 rounded-full bg-[#2a2a4a] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${renderFailed ? 'bg-red-500' : 'bg-studio-accent'}`}
                      style={{ width: `${renderDone ? 100 : Math.round(renderState.progress * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Download link */}
              {renderDone && renderState.url && (
                <a
                  href={`${API_BASE}${renderState.url}`}
                  download={`variant-${label.toLowerCase()}-${style}.mp4`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-1 w-full py-1 rounded bg-green-700 hover:bg-green-600 text-white text-[10px] font-medium transition-colors"
                >
                  ↓ Download {label}
                </a>
              )}

              {/* Render button */}
              {!renderDone && (
                <button
                  onClick={() => handleRender(label, script)}
                  disabled={isRendering || !script.compositionsJson}
                  className="w-full text-[10px] py-1 rounded border border-[#4a4a6a] text-studio-muted hover:text-studio-text hover:border-studio-accent disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  {isRendering ? `Rendering ${Math.round(renderState.progress * 100)}%` : renderFailed ? '↺ Retry Render' : '▶ Render Preview'}
                </button>
              )}

              {/* Use this variant */}
              <button
                onClick={() => onSelect(id)}
                className="w-full text-[10px] py-1 rounded border border-studio-accent text-studio-accent hover:bg-studio-accent hover:text-white transition-colors"
              >
                ✓ Use Variant {label}
              </button>
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4">
      <div className="w-full max-w-2xl bg-[#1a1a2e] border border-[#2a2a4a] rounded-xl shadow-2xl flex flex-col max-h-[90dvh]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#2a2a4a] shrink-0">
          <div>
            <h2 className="text-sm font-semibold text-studio-text">A/B Video Comparison</h2>
            <p className="text-[10px] text-studio-muted mt-0.5">Review storyboard, render previews, then choose a variant to load</p>
          </div>
          <button onClick={onClose} className="text-studio-muted hover:text-studio-text text-lg leading-none">✕</button>
        </div>

        {/* Side-by-side cards */}
        <div className="flex gap-3 p-4 overflow-y-auto flex-1">
          {renderVariantCard('A', styleA, scriptA, reviewA, idA, renderA)}
          {renderVariantCard('B', styleB, scriptB, reviewB, idB, renderB)}
        </div>

        {/* "Render Both" shortcut */}
        {scriptA?.status === 'completed' && scriptB?.status === 'completed' &&
          renderA.status === 'idle' && renderB.status === 'idle' && (
          <div className="px-4 pb-4 shrink-0">
            <button
              onClick={() => { void handleRender('A', scriptA); void handleRender('B', scriptB); }}
              className="w-full py-2 rounded-lg bg-studio-accent/10 border border-studio-accent/40 text-studio-accent text-xs font-medium hover:bg-studio-accent/20 transition-colors"
            >
              ▶▶ Render Both Variants
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

// ── Main panel ────────────────────────────────────────────────

export const WorkflowPanel: React.FC = () => {
  const { isGenerating, workflowStatus, generateFromPrompt, sceneCompositions, setActivePanel, ensureProjectId, addToast, viralHint, setViralHint } =
    useStudioStore();

  const [productTitle, setProductTitle] = React.useState('');
  const [category, setCategory] = React.useState<typeof PRODUCT_CATEGORIES[number]>('generic');
  const [tone, setTone] = React.useState<typeof TONES[number]>('professional');
  const [audience, setAudience] = React.useState('young adults aged 18-35');
  const [duration, setDuration] = React.useState<number>(15);
  const [style, setStyle] = React.useState<typeof STYLE_PRESETS[number]>('commercial');

  // A/B state
  const [abPending, setAbPending] = React.useState(false);
  const [abResult, setAbResult] = React.useState<{ idA: string; styleA: string; idB: string; styleB: string } | null>(null);

  const prompt = productTitle.trim()
    ? `Create a ${duration}-second ${tone} ${style} video ad for: ${productTitle}. Target audience: ${audience}.`
    : '';

  const handleGenerate = async () => {
    if (!productTitle.trim() || isGenerating) return;
    await generateFromPrompt(prompt, {
      productCategory: category,
      tone,
      targetAudience: audience,
      durationTarget: duration,
      stylePreset: style,
      sceneCount: Math.ceil(duration / 5),
    });
  };

  const handleABCompare = async () => {
    if (!productTitle.trim() || abPending) return;
    setAbPending(true);
    try {
      const projectId = await ensureProjectId();
      const styles: [typeof STYLE_PRESETS[number], typeof STYLE_PRESETS[number]] =
        style === 'commercial' ? ['commercial', 'cinematic'] : [style, 'commercial'];
      const result = await abApi.compare({
        projectId,
        prompt,
        productTitle,
        productCategory: category,
        tone,
        targetAudience: audience,
        durationTarget: duration,
        stylePresetA: styles[0],
        stylePresetB: styles[1],
      });
      setAbResult({ idA: result.variantA.id, styleA: result.variantA.stylePreset, idB: result.variantB.id, styleB: result.variantB.stylePreset });
    } catch (err) {
      addToast('A/B compare failed', 'error');
      console.error(err);
    } finally {
      setAbPending(false);
    }
  };

  return (
    <div className="p-3 space-y-3">
      <h3 className="text-[10px] font-semibold text-studio-muted uppercase tracking-wider">
        AI Video Generation
      </h3>

      {/* Viral DNA hint banner */}
      {viralHint && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-2.5 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-semibold text-red-300 flex items-center gap-1">
              🔥 爆款参考：{viralHint.title}
            </span>
            <button
              onClick={() => setViralHint(null)}
              className="text-studio-muted hover:text-studio-text text-xs shrink-0"
              aria-label="Dismiss hint"
            >
              ✕
            </button>
          </div>
          <div className="flex gap-1.5 flex-wrap">
            <span className="text-xs bg-orange-500/20 text-orange-300 px-1.5 py-0.5 rounded-full">
              {viralHint.hookType}
            </span>
            <span className="text-xs bg-white/10 text-studio-text px-1.5 py-0.5 rounded-full">
              {viralHint.style}
            </span>
          </div>
          {viralHint.narrationPattern && (
            <p className="text-xs text-studio-muted leading-relaxed">{viralHint.narrationPattern}</p>
          )}
          {viralHint.sellingPoints.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {viralHint.sellingPoints.slice(0, 4).map((sp, i) => (
                <span key={i} className="text-xs bg-studio-accent/20 text-studio-accent px-1.5 py-0.5 rounded">
                  {sp}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Pipeline step visualizer */}
      <PipelineView isGenerating={isGenerating} workflowStatus={workflowStatus} />

      {/* Product Title */}
      <div>
        <label className="block text-[10px] text-studio-muted mb-1">Product Name *</label>
        <input
          type="text"
          value={productTitle}
          onChange={(e) => setProductTitle(e.target.value)}
          placeholder="e.g. Wireless Noise-Cancelling Headphones"
          className="w-full bg-studio-bg border border-studio-border rounded px-2 py-1.5 text-xs text-studio-text placeholder-studio-muted focus:outline-none focus:border-studio-accent"
        />
      </div>

      {/* Category + Duration row */}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-[10px] text-studio-muted mb-1">Category</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as typeof category)}
            className="w-full bg-studio-bg border border-studio-border rounded px-2 py-1.5 text-xs text-studio-text focus:outline-none focus:border-studio-accent"
          >
            {PRODUCT_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[10px] text-studio-muted mb-1">Duration</label>
          <select
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            className="w-full bg-studio-bg border border-studio-border rounded px-2 py-1.5 text-xs text-studio-text focus:outline-none focus:border-studio-accent"
          >
            {DURATIONS.map((d) => (
              <option key={d} value={d}>{d}s</option>
            ))}
          </select>
        </div>
      </div>

      {/* Tone + Style row */}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-[10px] text-studio-muted mb-1">Tone</label>
          <select
            value={tone}
            onChange={(e) => setTone(e.target.value as typeof tone)}
            className="w-full bg-studio-bg border border-studio-border rounded px-2 py-1.5 text-xs text-studio-text focus:outline-none focus:border-studio-accent"
          >
            {TONES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[10px] text-studio-muted mb-1">Style</label>
          <select
            value={style}
            onChange={(e) => setStyle(e.target.value as typeof style)}
            className="w-full bg-studio-bg border border-studio-border rounded px-2 py-1.5 text-xs text-studio-text focus:outline-none focus:border-studio-accent"
          >
            {STYLE_PRESETS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Target Audience */}
      <div>
        <label className="block text-[10px] text-studio-muted mb-1">Target Audience</label>
        <input
          type="text"
          value={audience}
          onChange={(e) => setAudience(e.target.value)}
          placeholder="e.g. young adults aged 18-35"
          className="w-full bg-studio-bg border border-studio-border rounded px-2 py-1.5 text-xs text-studio-text placeholder-studio-muted focus:outline-none focus:border-studio-accent"
        />
      </div>

      {/* Prompt preview */}
      {prompt && (
        <div className="p-2 rounded bg-studio-bg border border-studio-border">
          <p className="text-[10px] text-studio-muted leading-relaxed">{prompt}</p>
        </div>
      )}

      {/* Generate buttons */}
      <button
        onClick={handleGenerate}
        disabled={isGenerating || !productTitle.trim()}
        className="w-full py-2 text-xs font-medium rounded bg-studio-accent text-white hover:opacity-80 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
      >
        {isGenerating ? (
          <span className="flex items-center justify-center gap-2">
            <span className="animate-pulse">●</span> Generating...
          </span>
        ) : (
          '▶ Generate Video'
        )}
      </button>

      <button
        onClick={handleABCompare}
        disabled={abPending || isGenerating || !productTitle.trim()}
        className="w-full py-1.5 text-xs font-medium rounded border border-[#2a2a4a] text-studio-muted hover:text-studio-text hover:border-studio-accent/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
      >
        {abPending ? '⟳ Comparing...' : '⚖ A/B Compare Styles'}
      </button>

      {/* Status feedback */}
      {workflowStatus !== 'idle' && (
        <div className="p-2 rounded bg-studio-bg border border-studio-border">
          <div className="flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${
                workflowStatus === 'completed'
                  ? 'bg-green-500'
                  : workflowStatus === 'failed'
                    ? 'bg-red-500'
                    : 'bg-yellow-500 animate-pulse'
              }`}
            />
            <span className="text-[11px] text-studio-muted">
              {workflowStatus === 'generating'
                ? 'Running AI pipeline: script → storyboard → composition...'
                : workflowStatus === 'completed'
                  ? `Done! ${sceneCompositions.length} scenes generated.`
                  : 'Generation failed. Please try again.'}
            </span>
          </div>
          {workflowStatus === 'completed' && sceneCompositions.length > 0 && (
            <button
              onClick={() => setActivePanel('storyboard')}
              className="mt-2 w-full py-1.5 text-xs font-medium rounded border border-studio-accent text-studio-accent hover:bg-studio-accent hover:text-white transition-colors"
            >
              View Storyboard →
            </button>
          )}
        </div>
      )}

      {/* A/B compare modal */}
      {abResult && (
        <ABResultView
          idA={abResult.idA}
          styleA={abResult.styleA}
          idB={abResult.idB}
          styleB={abResult.styleB}
          onClose={() => setAbResult(null)}
          onSelect={(id) => {
            addToast(`Selected script ${id.slice(0, 6)}… — load it from the Script panel`, 'info');
            setAbResult(null);
          }}
        />
      )}
    </div>
  );
};
