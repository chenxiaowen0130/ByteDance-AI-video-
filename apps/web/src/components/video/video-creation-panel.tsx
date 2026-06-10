'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useStudioStore } from '@/stores/studio-store';
import { API_BASE, clipApi, type SmartComposeReadiness, type ServerGeneratedAsset, type GenerationMode } from '@/lib/api';

// ── BGM presets ───────────────────────────────────────────────

const BGM_TRACKS = [
  { id: 'none', label: 'No BGM', url: null },
  { id: 'commercial', label: '🎵 Upbeat Commercial', url: '/bgm/commercial.mp3' },
  { id: 'cinematic', label: '🎬 Cinematic', url: '/bgm/cinematic.mp3' },
  { id: 'social', label: '📱 Social Media', url: '/bgm/social.mp3' },
  { id: 'relaxed', label: '🌿 Relaxed', url: '/bgm/relaxed.mp3' },
] as const;

// ── Sub-components ────────────────────────────────────────────

const SectionHeader: React.FC<{ step: number; title: string; subtitle?: string }> = ({
  step,
  title,
  subtitle,
}) => (
  <div className="flex items-center gap-2 mb-2">
    <span className="w-5 h-5 rounded-full bg-studio-accent text-white text-[9px] font-bold flex items-center justify-center shrink-0">
      {step}
    </span>
    <div>
      <p className="text-[11px] font-semibold text-studio-text">{title}</p>
      {subtitle && <p className="text-[9px] text-studio-muted">{subtitle}</p>}
    </div>
  </div>
);

const StatusBadge: React.FC<{ status: ServerGeneratedAsset['status'] }> = ({ status }) => {
  const map = {
    pending: { cls: 'bg-gray-700/50 text-gray-400', label: 'Pending' },
    generating: { cls: 'bg-yellow-900/50 text-yellow-400', label: 'Generating…' },
    completed: { cls: 'bg-green-900/50 text-green-400', label: 'Done' },
    failed: { cls: 'bg-red-900/50 text-red-400', label: 'Failed' },
  };
  const { cls, label } = map[status];
  return (
    <span className={`text-[9px] px-1.5 py-0.5 rounded font-medium ${cls}`}>{label}</span>
  );
};

// ── Scene card in creation panel ──────────────────────────────

const SceneGenerationCard: React.FC<{
  sceneIndex: number;
  sceneTitle: string;
  asset: ServerGeneratedAsset | undefined;
}> = ({ sceneIndex, sceneTitle, asset }) => {
  const addAssetNode = useStudioStore((s) => s.addAssetNode);
  const loadScene = useStudioStore((s) => s.loadScene);
  const retrySceneAsset = useStudioStore((s) => s.retrySceneAsset);

  const previewUrl = asset?.publicUrl;
  const isImage = asset?.type === 'image';
  const isVideo = asset?.type === 'video';

  const handleAddToTimeline = () => {
    if (!previewUrl) return;
    loadScene(sceneIndex);
    // Synthetic StudioAsset for the generated media
    addAssetNode({
      id: asset!.id,
      name: `Generated ${asset!.type} scene ${sceneIndex + 1}`,
      blobUrl: previewUrl,
      publicUrl: previewUrl,
      mimeType: isImage ? 'image/jpeg' : 'video/mp4',
      fileSize: 0,
      category: isImage ? 'image' : 'video',
      uploadState: 'uploaded',
      fingerprint: asset!.id,
      addedAt: asset!.createdAt ?? Date.now(),
    });
  };

  return (
    <div className="flex items-start gap-2 p-2 rounded bg-studio-bg border border-studio-border">
      {/* Thumbnail */}
      <div className="w-16 h-10 rounded bg-studio-surface border border-studio-border overflow-hidden shrink-0 flex items-center justify-center">
        {asset?.status === 'generating' && (
          <div className="w-4 h-4 border-2 border-studio-accent border-t-transparent rounded-full animate-spin" />
        )}
        {asset?.status === 'completed' && previewUrl && isImage && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={previewUrl} alt="" className="w-full h-full object-cover" />
        )}
        {asset?.status === 'completed' && previewUrl && isVideo && (
          <video
            src={previewUrl}
            className="w-full h-full object-cover"
            muted
            playsInline
            preload="metadata"
          />
        )}
        {(!asset || asset.status === 'pending') && (
          <span className="text-[10px] text-studio-muted">{sceneIndex + 1}</span>
        )}
        {asset?.status === 'failed' && (
          <span className="text-[10px] text-red-400">✗</span>
        )}
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <p className="text-[11px] font-medium text-studio-text truncate">{sceneTitle}</p>
        <div className="flex items-center gap-1.5 mt-0.5">
          {asset ? (
            <StatusBadge status={asset.status} />
          ) : (
            <span className="text-[9px] text-studio-muted">Not started</span>
          )}
        </div>
      </div>

      {/* Add to timeline */}
      {asset?.status === 'completed' && previewUrl && (
        <button
          onClick={handleAddToTimeline}
          className="shrink-0 text-[9px] px-1.5 py-1 rounded border border-studio-border text-studio-muted hover:text-studio-text hover:border-studio-accent/50 transition-colors"
          title="Add to scene timeline"
        >
          + Scene
        </button>
      )}

      {/* Retry on failure */}
      {asset?.status === 'failed' && (
        <button
          onClick={() => retrySceneAsset(asset.id)}
          className="shrink-0 text-[9px] px-1.5 py-1 rounded border border-red-700 text-red-400 hover:bg-red-900/30 transition-colors"
          title="Retry generation"
        >
          ↻ Retry
        </button>
      )}
    </div>
  );
};

// ── Readiness checklist ───────────────────────────────────────

const ReadinessChecklist: React.FC<{ scriptId: string }> = ({ scriptId }) => {
  const [readiness, setReadiness] = useState<SmartComposeReadiness | null>(null);

  useEffect(() => {
    let cancelled = false;
    clipApi.getReadiness(scriptId).then((r) => { if (!cancelled) setReadiness(r); }).catch(() => {});
    return () => { cancelled = true; };
  }, [scriptId]);

  if (!readiness) return null;

  const items = [
    { key: 'storyboard', icon: '📋', label: `分镜脚本 (${readiness.sceneCount} 场)`, done: readiness.sceneCount > 0 },
    { key: 'clip',       icon: '✂️',  label: `智能剪辑 (${readiness.readyClips}/${readiness.totalClips} 匹配)`, done: readiness.hasClipPlan },
    { key: 'tts',        icon: '🎙️', label: '配音合成', done: readiness.hasTts },
    { key: 'bgm',        icon: '🎵',  label: '背景音乐', done: readiness.hasBgm },
  ] as const;

  const readyCount = items.filter((i) => i.done).length;

  return (
    <div className="rounded-lg bg-zinc-800/40 border border-zinc-700 p-2.5 space-y-1.5 text-[10px]">
      <div className="flex items-center justify-between">
        <span className="text-zinc-400 font-semibold uppercase tracking-wider text-[9px]">合成就绪</span>
        <span className="text-zinc-500">{readyCount}/{items.length}</span>
      </div>
      {items.map((item) => (
        <div key={item.key} className="flex items-center gap-1.5">
          <span>{item.icon}</span>
          <span className={`flex-1 ${item.done ? 'text-emerald-400' : 'text-zinc-500'}`}>{item.label}</span>
          <span className={item.done ? 'text-emerald-400' : 'text-zinc-700'}>{item.done ? '✓' : '—'}</span>
        </div>
      ))}
      {readiness.totalDurationSec > 0 && (
        <div className="pt-1 border-t border-zinc-700/60">
          <span className="text-zinc-500">预计时长 <span className="text-zinc-300 font-mono">{readiness.totalDurationSec}s</span></span>
        </div>
      )}
    </div>
  );
};

// ── Render progress bar ───────────────────────────────────────

const RenderProgressBar: React.FC<{
  progress: number;
  status: string;
}> = ({ progress, status }) => {
  const pct = Math.round(progress * 100);
  const isActive = ['queued', 'running'].includes(status);

  return (
    <div className="space-y-1">
      <div className="h-2 bg-studio-bg rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            status === 'failed'
              ? 'bg-red-500'
              : status === 'completed'
                ? 'bg-green-500'
                : 'bg-studio-accent'
          } ${isActive ? 'animate-pulse' : ''}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="text-[9px] text-studio-muted text-center">
        {status === 'idle' && 'Ready to render'}
        {status === 'queued' && 'Queued…'}
        {status === 'running' && `Rendering ${pct}%`}
        {status === 'completed' && 'Render complete ✓'}
        {status === 'failed' && 'Render failed ✗'}
      </p>
    </div>
  );
};

// ── Main VideoCreationPanel ───────────────────────────────────

export const VideoCreationPanel: React.FC = () => {
  const storyboard = useStudioStore((s) => s.storyboard);
  const script = useStudioStore((s) => s.script);
  const serverScriptId = useStudioStore((s) => s.serverScriptId);
  const generatedSceneAssets = useStudioStore((s) => s.generatedSceneAssets);
  const generationPending = useStudioStore((s) => s.generationPending);
  const generationProgressMessage = useStudioStore((s) => s.generationProgressMessage);
  const generationRetryCount = useStudioStore((s) => s.generationRetryCount);
  const renderJobStatus = useStudioStore((s) => s.renderJobStatus);
  const renderJobProgress = useStudioStore((s) => s.renderJobProgress);
  const renderOutputUrl = useStudioStore((s) => s.renderOutputUrl);
  const engine = useStudioStore((s) => s.engine);

  const generateSceneVisuals = useStudioStore((s) => s.generateSceneVisuals);
  const pollGeneratedAssets = useStudioStore((s) => s.pollGeneratedAssets);
  const generateNarration = useStudioStore((s) => s.generateNarration);
  const startServerRender = useStudioStore((s) => s.startServerRender);
  const saveScriptToServer = useStudioStore((s) => s.saveScriptToServer);
  const bgmTrack = useStudioStore((s) => s.bgmTrack);
  const setBgmTrack = useStudioStore((s) => s.setBgmTrack);

  const [genMode, setGenMode] = useState<GenerationMode>('text-to-image');
  const [narrationPending, setNarrationPending] = useState(false);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Poll for asset updates while generation is in progress
  useEffect(() => {
    const hasInProgress = generatedSceneAssets.some(
      (a) => a.status === 'pending' || a.status === 'generating',
    );

    if (hasInProgress && !pollingRef.current) {
      pollingRef.current = setInterval(() => {
        pollGeneratedAssets().catch(() => {});
      }, 2500);
    } else if (!hasInProgress && pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }

    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, [generatedSceneAssets, pollGeneratedAssets]);

  // Also poll on mount if scriptId is set
  useEffect(() => {
    if (serverScriptId) {
      pollGeneratedAssets().catch(() => {});
    }
  }, [serverScriptId, pollGeneratedAssets]);

  if (!storyboard || storyboard.scenes.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-48 gap-2 text-center px-4">
        <span className="text-2xl opacity-30">🎬</span>
        <p className="text-xs text-studio-muted">
          No storyboard yet. Use the AI panel to generate a script first.
        </p>
      </div>
    );
  }

  // Map scene assets by sceneIndex for fast lookup
  const assetByScene = new Map<number, ServerGeneratedAsset>();
  for (const a of generatedSceneAssets) {
    // Keep the latest completed one, or fall back to any status
    const existing = assetByScene.get(a.sceneIndex);
    if (!existing || a.status === 'completed') {
      assetByScene.set(a.sceneIndex, a);
    }
  }

  const narrationAsset = generatedSceneAssets.find(
    (a) => a.sceneIndex === -1 && a.type === 'audio',
  );

  const completedCount = generatedSceneAssets.filter(
    (a) => a.sceneIndex >= 0 && a.status === 'completed',
  ).length;

  const totalScenes = storyboard.scenes.length;

  const allDone = completedCount >= totalScenes;

  const isRenderActive =
    renderJobStatus === 'queued' || renderJobStatus === 'running';

  const handleGenerateVisuals = async () => {
    if (generationPending) return;
    await generateSceneVisuals(genMode);
  };

  const handleNarration = async () => {
    if (narrationPending) return;
    setNarrationPending(true);
    try {
      await generateNarration();
    } finally {
      setNarrationPending(false);
    }
  };

  const handleRender = async () => {
    if (isRenderActive || !engine) return;
    await startServerRender();
  };

  return (
    <div className="p-3 space-y-4 pb-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-[10px] font-semibold text-studio-muted uppercase tracking-wider">
          Video Creation
        </h3>
        {serverScriptId ? (
          <span className="text-[9px] text-green-400">Script saved ✓</span>
        ) : (
          <button
            onClick={() => saveScriptToServer().catch(() => {})}
            className="text-[9px] text-studio-muted hover:text-studio-text underline"
          >
            Save script first
          </button>
        )}
      </div>

      {/* ── Step 1: Generate Visuals ── */}
      <section className="space-y-2">
        <SectionHeader
          step={1}
          title="Generate Scene Visuals"
          subtitle="AI creates images or video clips for each scene"
        />

        {/* Mode selector */}
        <div className="flex gap-1">
          {(
            [
              { mode: 'text-to-image', label: '🖼 Images' },
              { mode: 'text-to-video', label: '🎬 Clips' },
            ] as const
          ).map(({ mode, label }) => (
            <button
              key={mode}
              onClick={() => setGenMode(mode)}
              className={`flex-1 py-1 text-[10px] rounded border transition-colors ${
                genMode === mode
                  ? 'border-studio-accent bg-studio-accent/10 text-studio-accent'
                  : 'border-studio-border text-studio-muted hover:text-studio-text'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {generationProgressMessage && (
          <p className="text-[10px] text-studio-muted">
            {generationProgressMessage}
            {generationRetryCount > 0 ? ` (poll #${generationRetryCount})` : ''}
          </p>
        )}

        {/* Generate button */}
        <button
          onClick={handleGenerateVisuals}
          disabled={generationPending || !serverScriptId}
          className="w-full py-1.5 text-[11px] font-medium rounded bg-studio-accent text-white hover:opacity-80 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
        >
          {generationPending
            ? 'Generating…'
            : `Generate ${totalScenes} Scene${totalScenes > 1 ? 's' : ''}`}
        </button>

        {!serverScriptId && (
          <p className="text-[9px] text-studio-muted text-center">
            Save the script first to enable generation
          </p>
        )}

        {/* Progress summary */}
        {generatedSceneAssets.some((a) => a.sceneIndex >= 0) && (
          <div className="flex items-center gap-2">
            <div className="flex-1 h-1 bg-studio-bg rounded-full overflow-hidden">
              <div
                className="h-full bg-green-500 transition-all duration-300"
                style={{ width: `${(completedCount / totalScenes) * 100}%` }}
              />
            </div>
            <span className="text-[9px] text-studio-muted shrink-0">
              {completedCount}/{totalScenes}
            </span>
          </div>
        )}

        {/* Scene cards */}
        <div className="space-y-1.5">
          {storyboard.scenes.map((scene, i) => (
            <SceneGenerationCard
              key={scene.index}
              sceneIndex={i}
              sceneTitle={scene.title || `Scene ${i + 1}`}
              asset={assetByScene.get(i)}
            />
          ))}
        </div>
      </section>

      {/* Divider */}
      <div className="border-t border-studio-border" />

      {/* ── Step 2: Voice Narration ── */}
      <section className="space-y-2">
        <SectionHeader
          step={2}
          title="Voice Narration"
          subtitle="Generate TTS audio from script text"
        />

        {script && (
          <p className="text-[10px] text-studio-muted italic line-clamp-2 px-1">
            "{script.hook}"
          </p>
        )}

        {narrationAsset?.status === 'completed' ? (
          <div className="flex items-center gap-2 p-2 rounded bg-green-900/20 border border-green-700/30">
            <span className="text-green-400 text-sm">🎤</span>
            <div className="flex-1 min-w-0">
              <p className="text-[10px] text-green-300">Audio generated</p>
              {narrationAsset.publicUrl && (
                <a
                  href={`${API_BASE}${narrationAsset.publicUrl}`}
                  download="narration.mp3"
                  className="text-[9px] text-green-400 underline"
                >
                  Download MP3
                </a>
              )}
            </div>
          </div>
        ) : (
          <button
            onClick={handleNarration}
            disabled={narrationPending || !serverScriptId || !script}
            className="w-full py-1.5 text-[11px] rounded border border-studio-border text-studio-muted hover:text-studio-text hover:border-studio-accent/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {narrationPending || narrationAsset?.status === 'generating'
              ? '🎤 Generating audio…'
              : '🎤 Generate Narration'}
          </button>
        )}
      </section>

      {/* Divider */}
      <div className="border-t border-studio-border" />

      {/* ── Step 2.5: Background Music ── */}
      <section className="space-y-2">
        <SectionHeader
          step={3}
          title="Background Music"
          subtitle="Choose an optional BGM track"
        />
        <div className="grid grid-cols-1 gap-1">
          {BGM_TRACKS.map((track) => {
            const selected = bgmTrack === track.url;
            return (
              <button
                key={track.id}
                onClick={() => setBgmTrack(track.url)}
                className={`text-left text-[11px] px-2 py-1.5 rounded border transition-colors ${
                  selected
                    ? 'border-studio-accent text-studio-text bg-studio-accent/10'
                    : 'border-studio-border text-studio-muted hover:text-studio-text hover:border-studio-accent/40'
                }`}
              >
                {track.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Divider */}
      <div className="border-t border-studio-border" />

      {/* ── Step 3 → 4: Render Final Video ── */}
      <section className="space-y-2">
        <SectionHeader
          step={4}
          title="Render Final Video"
          subtitle="Composite all scenes into an MP4 file"
        />

        {serverScriptId && <ReadinessChecklist scriptId={serverScriptId} />}

        {allDone && (
          <p className="text-[9px] text-green-400 text-center">
            ✓ All visuals ready — good to render!
          </p>
        )}

        <RenderProgressBar
          progress={renderJobProgress}
          status={renderJobStatus}
        />

        {renderJobStatus === 'idle' || renderJobStatus === 'failed' ? (
          <button
            onClick={handleRender}
            disabled={isRenderActive || !engine}
            className="w-full py-1.5 text-[11px] font-medium rounded bg-studio-accent text-white hover:opacity-80 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
          >
            {renderJobStatus === 'failed' ? '↻ Retry Render' : '▶ Render MP4'}
          </button>
        ) : renderJobStatus === 'completed' ? (
          renderOutputUrl && (
            <a
              href={`${API_BASE}${renderOutputUrl}`}
              download="video.mp4"
              className="block w-full py-1.5 text-[11px] font-medium text-center rounded bg-green-700 text-white hover:opacity-80 transition-opacity"
            >
              ⬇ Download video.mp4
            </a>
          )
        ) : (
          <button
            disabled
            className="w-full py-1.5 text-[11px] font-medium rounded bg-studio-accent/50 text-white cursor-not-allowed"
          >
            Rendering…
          </button>
        )}
      </section>
    </div>
  );
};
