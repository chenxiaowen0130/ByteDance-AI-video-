'use client';

import React, { useRef, useEffect, useCallback } from 'react';
import { Player, type PlayerRef } from '@remotion/player';
import type { SceneComposition } from 'shared';
import { CompositionFromScene } from 'video-engine/client';
import { compositionToPreviewVM } from '@/adapters/preview-adapter';
import { frameSync } from '@/runtime/frame-sync';
import { useStudioStore } from '@/stores/studio-store';

// ─── Remotion composition component ─────────────────────────────────────────
// Declared OUTSIDE the rendering component so the Player never re-mounts due
// to a new component reference on every render.
type VideoCompProps = { composition: SceneComposition };
const VideoComposition: React.FC<VideoCompProps> = ({ composition }) => (
  <CompositionFromScene composition={composition} />
);

// ─── Preview Player ──────────────────────────────────────────────────────────

interface Props {
  composition: SceneComposition | null;
}

export const PreviewPlayer: React.FC<Props> = ({ composition }) => {
  const playerRef = useRef<PlayerRef>(null);
  const vm = compositionToPreviewVM(composition);

  const sceneCompositions = useStudioStore((s) => s.sceneCompositions);
  const activeSceneIndex = useStudioStore((s) => s.activeSceneIndex);
  const loadScene = useStudioStore((s) => s.loadScene);

  // Bind the Remotion PlayerRef to frameSync so timeline controls delegate
  // to the real player (seek, play, pause).
  useEffect(() => {
    frameSync.bindPlayer(
      playerRef as { current: { seekTo(f: number): void; play(): void; pause(): void; isPlaying(): boolean } | null },
    );
    return () => frameSync.bindPlayer(null);
  }, []);

  // Subscribe to frame updates via the Player's event API (v4)
  const handleFrameUpdate = useCallback((frame: number) => {
    frameSync.onPlayerFrame(frame);
  }, []);

  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;
    // Remotion Player v4 fires 'frameupdate' events on the ref
    const handler = (e: { detail: { frame: number } }) => {
      handleFrameUpdate(e.detail.frame);
    };
    player.addEventListener('frameupdate', handler as Parameters<typeof player.addEventListener>[1]);
    return () => player.removeEventListener('frameupdate', handler as Parameters<typeof player.removeEventListener>[1]);
  });

  const prevScene = () => {
    if (activeSceneIndex > 0) loadScene(activeSceneIndex - 1);
  };
  const nextScene = () => {
    if (activeSceneIndex < sceneCompositions.length - 1) loadScene(activeSceneIndex + 1);
  };

  // ── Empty state ──────────────────────────────────────────────────────────
  if (!composition) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-black gap-3">
        <div className="text-5xl opacity-10 select-none">▶</div>
        <p className="text-studio-muted text-sm">No composition loaded</p>
        <p className="text-[11px] text-studio-muted/60">Use the AI panel to generate scenes</p>
      </div>
    );
  }

  const showSceneNav = sceneCompositions.length > 1;

  return (
    <div className="w-full h-full flex flex-col bg-black">
      {/* ── Multi-scene navigation bar ─────────────────────────────── */}
      {showSceneNav && (
        <div className="flex items-center gap-2 px-3 py-1 bg-studio-surface/90 border-b border-studio-border shrink-0">
          <button
            onClick={prevScene}
            disabled={activeSceneIndex === 0}
            className="w-6 h-6 flex items-center justify-center rounded text-studio-muted hover:text-studio-text disabled:opacity-30 transition-colors"
            title="Previous scene"
          >
            ‹
          </button>
          <span className="text-[10px] text-studio-muted tabular-nums">
            Scene&nbsp;
            <span className="text-studio-text">{activeSceneIndex + 1}</span>
            &nbsp;/&nbsp;{sceneCompositions.length}
          </span>
          <button
            onClick={nextScene}
            disabled={activeSceneIndex === sceneCompositions.length - 1}
            className="w-6 h-6 flex items-center justify-center rounded text-studio-muted hover:text-studio-text disabled:opacity-30 transition-colors"
            title="Next scene"
          >
            ›
          </button>
          {/* Dot indicators */}
          <div className="flex gap-1.5 ml-2">
            {sceneCompositions.map((_, i) => (
              <button
                key={i}
                onClick={() => loadScene(i)}
                className={`rounded-full transition-all duration-150 ${
                  i === activeSceneIndex
                    ? 'w-3 h-2 bg-studio-accent'
                    : 'w-2 h-2 bg-studio-border hover:bg-studio-muted'
                }`}
                title={`Scene ${i + 1}`}
              />
            ))}
          </div>
        </div>
      )}

      {/* ── Remotion Player ───────────────────────────────────────── */}
      <div className="flex-1 relative min-h-0 overflow-hidden">
        <Player
          ref={playerRef}
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          component={VideoComposition as React.ComponentType<any>}
          inputProps={{ composition }}
          durationInFrames={Math.max(1, vm.durationInFrames)}
          compositionWidth={vm.width}
          compositionHeight={vm.height}
          fps={vm.fps}
          style={{ width: '100%', height: '100%' }}
          controls
          clickToPlay
          loop
        />
        {/* Info badge */}
        <div className="absolute top-2 right-2 pointer-events-none">
          <span className="text-[9px] text-white/50 bg-black/60 px-1.5 py-0.5 rounded font-mono">
            {vm.width}×{vm.height} · {vm.fps}fps
          </span>
        </div>
      </div>
    </div>
  );
};
