'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useStudioStore } from '@/stores/studio-store';
import { frameSync } from '@/runtime/frame-sync';
import { compositionToTimelineClips } from '@/adapters/timeline-adapter';

export const TimelineView: React.FC = () => {
  const engine = useStudioStore((s) => s.engine);
  const { selectedNodeIds, timelineZoom, selectNode, setTimelineZoom } = useStudioStore();
  const sceneCompositions = useStudioStore((s) => s.sceneCompositions);
  const activeSceneIndex = useStudioStore((s) => s.activeSceneIndex);
  const loadScene = useStudioStore((s) => s.loadScene);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const scrubbing = useRef(false);
  const timelineRef = useRef<HTMLDivElement>(null);

  // Subscribe to frame sync
  useEffect(() => {
    const unsub = frameSync.subscribe(() => {
      setFrame(frameSync.currentFrame);
      setPlaying(frameSync.isPlaying);
    });
    return unsub;
  }, []);

  // ── Keyboard shortcuts ─────────────────────────────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Ignore when typing in inputs
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        frameSync.togglePlay();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        frameSync.stepForward(e.shiftKey ? 10 : 1);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        frameSync.stepBackward(e.shiftKey ? 10 : 1);
      } else if (e.code === 'Home') {
        e.preventDefault();
        frameSync.seek(0);
      } else if (e.code === 'End') {
        e.preventDefault();
        frameSync.seek(frameSync.durationInFrames - 1);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const composition = engine?.composition;
  const durationFrames = frameSync.durationInFrames;
  const pixelsPerFrame = timelineZoom;
  const clips = composition ? compositionToTimelineClips(composition) : [];

  // ── Scrub helpers ──────────────────────────────────────────────────────
  const pixelToFrame = useCallback(
    (clientX: number): number => {
      if (!timelineRef.current) return 0;
      const rect = timelineRef.current.getBoundingClientRect();
      // Subtract the 96px label column
      const x = clientX - rect.left - 96;
      return Math.max(0, Math.min(Math.round(x / pixelsPerFrame), durationFrames - 1));
    },
    [pixelsPerFrame, durationFrames],
  );

  const handleTimelineMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if ((e.target as HTMLElement).dataset.clip) return; // clip click handled separately
      scrubbing.current = true;
      frameSync.seek(pixelToFrame(e.clientX));

      const onMove = (me: MouseEvent) => {
        if (!scrubbing.current) return;
        frameSync.seek(pixelToFrame(me.clientX));
      };
      const onUp = () => {
        scrubbing.current = false;
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    },
    [pixelToFrame],
  );

  return (
    <div className="flex flex-col h-full bg-studio-surface select-none">
      {/* ── Scene tabs ──────────────────────────────────────────────── */}
      {sceneCompositions.length > 1 && (
        <div className="flex border-b border-studio-border overflow-x-auto shrink-0 bg-studio-bg/60">
          {sceneCompositions.map((_, i) => (
            <button
              key={i}
              onClick={() => loadScene(i)}
              className={`px-3 py-1 text-[10px] font-medium whitespace-nowrap transition-colors ${
                i === activeSceneIndex
                  ? 'text-studio-accent border-b-2 border-studio-accent bg-studio-surface'
                  : 'text-studio-muted hover:text-studio-text'
              }`}
            >
              Scene {i + 1}
            </button>
          ))}
        </div>
      )}

      {/* ── Toolbar ─────────────────────────────────────────────────── */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-studio-border bg-studio-bg/50 shrink-0">
        <button
          onClick={() => frameSync.togglePlay()}
          className="w-6 h-6 flex items-center justify-center rounded bg-studio-accent text-white hover:opacity-80 text-xs"
          title="Play / Pause (Space)"
        >
          {playing ? '⏸' : '▶'}
        </button>
        <button
          onClick={() => frameSync.seek(0)}
          className="px-1.5 py-0.5 text-[10px] text-studio-muted hover:text-studio-text rounded"
          title="Go to start (Home)"
        >
          ⏮
        </button>
        <span className="text-xs text-studio-muted tabular-nums">
          {frame}&nbsp;/&nbsp;{durationFrames}
        </span>
        <span className="text-xs text-studio-muted">
          {(frame / 30).toFixed(2)}s
        </span>
        <div className="ml-auto flex items-center gap-1">
          <button
            onClick={() => setTimelineZoom(Math.max(0.5, timelineZoom - 0.5))}
            className="px-1.5 py-0.5 text-xs text-studio-muted hover:text-studio-text"
            title="Zoom out"
          >
            −
          </button>
          <span className="text-xs text-studio-muted w-8 text-center">{timelineZoom}×</span>
          <button
            onClick={() => setTimelineZoom(timelineZoom + 0.5)}
            className="px-1.5 py-0.5 text-xs text-studio-muted hover:text-studio-text"
            title="Zoom in"
          >
            +
          </button>
        </div>
      </div>

      {/* ── Timeline area ───────────────────────────────────────────── */}
      <div className="flex-1 overflow-auto timeline-scrollbar relative">
        <div
          ref={timelineRef}
          className="relative cursor-col-resize"
          style={{ width: Math.max(durationFrames * pixelsPerFrame + 96, 300), minHeight: '100%' }}
          onMouseDown={handleTimelineMouseDown}
        >
          {/* Frame ruler */}
          <div className="sticky top-0 z-40 bg-studio-surface h-6 border-b border-studio-border flex">
            {/* Label column spacer */}
            <div className="w-24 shrink-0 bg-studio-bg border-r border-studio-border" />
            <div className="relative flex-1">
              {Array.from({ length: Math.ceil(durationFrames / 30) + 1 }).map((_, i) => {
                const f = i * 30;
                return (
                  <div
                    key={f}
                    className="absolute top-0 flex flex-col items-start"
                    style={{ left: f * pixelsPerFrame }}
                  >
                    <div className="w-px h-2 bg-studio-border" />
                    <span className="text-[9px] text-studio-muted ml-0.5">{i}s</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Clip tracks */}
          <div className="relative" style={{ marginTop: 4 }}>
            {clips.map((clip, idx) => {
              const left = clip.startFrame * pixelsPerFrame;
              const width = Math.max(clip.durationInFrames * pixelsPerFrame, 4);
              const top = idx * 48;
              const isSelected = selectedNodeIds.includes(clip.id);

              return (
                <div
                  key={clip.id}
                  className="absolute flex items-center"
                  style={{ left: 0, right: 0, top, height: 48 }}
                >
                  {/* Label */}
                  <div className="absolute left-0 w-24 h-full flex items-center px-2 z-30 bg-studio-bg border-r border-studio-border">
                    <span className="text-[10px] text-studio-muted truncate">{clip.label}</span>
                  </div>
                  {/* Clip block */}
                  <div
                    data-clip="1"
                    className={`absolute h-8 rounded cursor-pointer border transition-colors ${
                      isSelected
                        ? 'border-studio-accent shadow-[0_0_0_1px_#e94560]'
                        : 'border-studio-border hover:border-studio-muted'
                    }`}
                    style={{
                      left: left + 96,
                      width: Math.max(width - 2, 4),
                      top: 8,
                      backgroundColor: clip.color,
                      opacity: 0.85,
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      selectNode(clip.id);
                    }}
                  >
                    <div className="px-2 h-full flex items-center">
                      <span className="text-[10px] text-white truncate">{clip.label}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Playhead */}
          <div
            className="absolute top-0 bottom-0 w-px z-50 pointer-events-none"
            style={{
              left: frame * pixelsPerFrame + 96,
              backgroundColor: '#e94560',
              boxShadow: '0 0 4px rgba(233,69,96,0.6)',
            }}
          >
            {/* Playhead handle */}
            <div
              className="absolute -top-0.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-studio-accent"
              style={{ boxShadow: '0 0 4px rgba(233,69,96,0.8)' }}
            />
          </div>
        </div>
      </div>

      {/* ── Status bar ──────────────────────────────────────────────── */}
      <div className="h-6 border-t border-studio-border flex items-center px-3 bg-studio-bg/50 shrink-0">
        <span className="text-[10px] text-studio-muted">
          {clips.length} clips · {durationFrames}f · {(durationFrames / 30).toFixed(1)}s
          &nbsp;·&nbsp;Space=play · ←→=step · Shift+←→=10f
        </span>
      </div>
    </div>
  );
};
