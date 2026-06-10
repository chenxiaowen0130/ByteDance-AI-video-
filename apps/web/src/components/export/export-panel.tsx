'use client';

import React, { useState } from 'react';
import { useStudioStore } from '@/stores/studio-store';
import { RatingStars } from '@/components/preview/rating-stars';
import { API_BASE } from '@/lib/api';

// ─── Types ────────────────────────────────────────────────────────────────────

type Resolution = '480p' | '720p' | '1080p';
type AspectRatio = '16:9' | '9:16' | '1:1';
type Format = 'mp4' | 'webm';

/** Map (resolution, aspect ratio) → { w, h } */
const DIMENSIONS: Record<Resolution, Record<AspectRatio, { w: number; h: number }>> = {
  '480p':  { '16:9': { w: 854,  h: 480  }, '9:16': { w: 480,  h: 854  }, '1:1': { w: 480,  h: 480  } },
  '720p':  { '16:9': { w: 1280, h: 720  }, '9:16': { w: 720,  h: 1280 }, '1:1': { w: 720,  h: 720  } },
  '1080p': { '16:9': { w: 1920, h: 1080 }, '9:16': { w: 1080, h: 1920 }, '1:1': { w: 1080, h: 1080 } },
};

const ASPECT_RATIOS: Array<{ label: string; value: AspectRatio; hint: string }> = [
  { label: '16:9', value: '16:9', hint: 'Landscape · YouTube' },
  { label: '9:16', value: '9:16', hint: 'Portrait · TikTok / Reels' },
  { label: '1:1',  value: '1:1',  hint: 'Square · Instagram' },
];

const RESOLUTIONS: Array<{ label: string; value: Resolution }> = [
  { label: '480p', value: '480p' },
  { label: '720p', value: '720p' },
  { label: '1080p', value: '1080p' },
];

// ─── Export Panel ─────────────────────────────────────────────────────────────

interface ExportPanelProps {
  onClose: () => void;
}

export const ExportPanel: React.FC<ExportPanelProps> = ({ onClose }) => {
  const {
    engine,
    sceneCompositions,
    activeSceneIndex,
    renderJobStatus,
    renderJobProgress,
    renderOutputUrl,
    serverScriptId,
    startServerRender,
    projectId,
  } = useStudioStore();

  const [resolution, setResolution] = useState<Resolution>('720p');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('9:16');
  const [format, setFormat] = useState<Format>('mp4');
  const [scope, setScope] = useState<'current' | 'all'>('current');

  const isRendering = renderJobStatus === 'queued' || renderJobStatus === 'running';
  const isDone = renderJobStatus === 'completed';
  const isFailed = renderJobStatus === 'failed';
  const hasComposition = engine?.composition != null;

  const dims = DIMENSIONS[resolution][aspectRatio];
  const outputResolution = `${dims.w}x${dims.h}`;

  const handleExport = async () => {
    if (isRendering || !hasComposition) return;
    await startServerRender({ outputFormat: format, outputResolution });
  };

  const progressPercent = Math.round(renderJobProgress * 100);

  // Download filename
  const filename = `video-scene${activeSceneIndex + 1}-${resolution}-${aspectRatio.replace(':', 'x')}.${format}`;

  return (
    // Backdrop
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      {/* Panel */}
      <div className="w-96 bg-studio-surface border border-studio-border rounded-xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-studio-border bg-studio-bg/60">
          <h2 className="text-sm font-semibold text-studio-text">Export Video</h2>
          <button
            onClick={onClose}
            className="w-6 h-6 flex items-center justify-center rounded text-studio-muted hover:text-studio-text transition-colors"
          >
            ✕
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* Composition info */}
          {hasComposition && (
            <div className="p-3 rounded-lg bg-studio-bg border border-studio-border text-[11px] text-studio-muted space-y-1">
              <div className="flex justify-between">
                <span>Duration</span>
                <span className="text-studio-text tabular-nums">
                  {engine?.composition?.durationInFrames ?? 0}f&nbsp;
                  ({((engine?.composition?.durationInFrames ?? 0) / 30).toFixed(1)}s)
                </span>
              </div>
              <div className="flex justify-between">
                <span>Scenes</span>
                <span className="text-studio-text">{sceneCompositions.length}</span>
              </div>
              {projectId && (
                <div className="flex justify-between">
                  <span>Project&nbsp;ID</span>
                  <span className="text-studio-text font-mono truncate max-w-36">{projectId}</span>
                </div>
              )}
            </div>
          )}

          {/* Scope selector */}
          {sceneCompositions.length > 1 && (
            <div>
              <label className="block text-[10px] text-studio-muted mb-1.5 uppercase tracking-wider">
                Scope
              </label>
              <div className="flex gap-2">
                {(['current', 'all'] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setScope(s)}
                    className={`flex-1 py-1.5 rounded text-xs font-medium border transition-colors ${
                      scope === s
                        ? 'bg-studio-accent border-studio-accent text-white'
                        : 'border-studio-border text-studio-muted hover:text-studio-text'
                    }`}
                  >
                    {s === 'current'
                      ? `Scene ${activeSceneIndex + 1} only`
                      : `All ${sceneCompositions.length} scenes`}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Aspect Ratio */}
          <div>
            <label className="block text-[10px] text-studio-muted mb-1.5 uppercase tracking-wider">
              Aspect Ratio
            </label>
            <div className="flex gap-2">
              {ASPECT_RATIOS.map((ar) => (
                <button
                  key={ar.value}
                  onClick={() => setAspectRatio(ar.value)}
                  title={ar.hint}
                  className={`flex-1 py-1.5 rounded text-xs font-medium border transition-colors ${
                    aspectRatio === ar.value
                      ? 'bg-studio-accent border-studio-accent text-white'
                      : 'border-studio-border text-studio-muted hover:text-studio-text'
                  }`}
                >
                  {ar.label}
                </button>
              ))}
            </div>
            <p className="text-[10px] text-studio-muted mt-1">{ASPECT_RATIOS.find((a) => a.value === aspectRatio)?.hint}</p>
          </div>

          {/* Resolution */}
          <div>
            <label className="block text-[10px] text-studio-muted mb-1.5 uppercase tracking-wider">
              Resolution
            </label>
            <div className="flex gap-2">
              {RESOLUTIONS.map((r) => (
                <button
                  key={r.value}
                  onClick={() => setResolution(r.value)}
                  className={`flex-1 py-1.5 rounded text-xs font-medium border transition-colors ${
                    resolution === r.value
                      ? 'bg-studio-accent border-studio-accent text-white'
                      : 'border-studio-border text-studio-muted hover:text-studio-text'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <p className="text-[10px] text-studio-muted mt-1">
              {dims.w}×{dims.h} px
            </p>
          </div>

          {/* Format */}
          <div>
            <label className="block text-[10px] text-studio-muted mb-1.5 uppercase tracking-wider">
              Format
            </label>
            <div className="flex gap-2">
              {(['mp4', 'webm'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setFormat(f)}
                  className={`flex-1 py-1.5 rounded text-xs font-medium border transition-colors ${
                    format === f
                      ? 'bg-studio-accent border-studio-accent text-white'
                      : 'border-studio-border text-studio-muted hover:text-studio-text'
                  }`}
                >
                  {f.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {/* Progress */}
          {(isRendering || isDone || isFailed) && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-studio-muted">
                  {isRendering ? 'Rendering…' : isDone ? 'Complete' : 'Failed'}
                </span>
                {isRendering && (
                  <span className="text-studio-text tabular-nums">{progressPercent}%</span>
                )}
              </div>
              <div className="h-1.5 rounded-full bg-studio-bg overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isFailed ? 'bg-red-500' : 'bg-studio-accent'
                  }`}
                  style={{ width: `${isDone ? 100 : progressPercent}%` }}
                />
              </div>
            </div>
          )}

          {/* Download */}
          {isDone && renderOutputUrl && (
            <a
              href={`${API_BASE}${renderOutputUrl}`}
              download={filename}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-2 w-full py-2 rounded-lg bg-green-600 hover:bg-green-500 text-white text-xs font-medium transition-colors"
            >
              ↓ Download {filename}
            </a>
          )}

          {/* Rating — shown after render completes */}
          {isDone && (
            <div className="pt-2 border-t border-gray-800">
              <p className="text-[11px] text-gray-400 text-center mb-2">How was this video?</p>
              <RatingStars scriptId={serverScriptId} />
            </div>
          )}

          {isFailed && (
            <p className="text-[11px] text-red-400 text-center">
              Render failed. Check the server logs and try again.
            </p>
          )}

          {/* Server render note */}
          {!serverScriptId && !projectId && (
            <p className="text-[10px] text-studio-muted/70 text-center">
              Generate a script first to enable server-side rendering.
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 pb-4 flex gap-2">
          <button
            onClick={onClose}
            className="flex-1 py-2 rounded-lg border border-studio-border text-studio-muted hover:text-studio-text text-xs transition-colors"
          >
            Close
          </button>
          <button
            onClick={handleExport}
            disabled={isRendering || !hasComposition}
            className="flex-1 py-2 rounded-lg bg-studio-accent text-white text-xs font-medium hover:opacity-80 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
          >
            {isRendering
              ? `Rendering ${progressPercent}%`
              : isDone
                ? 'Re-render'
                : 'Start Render'}
          </button>
        </div>
      </div>
    </div>
  );
};
