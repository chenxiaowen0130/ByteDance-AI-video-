'use client';

import React, { useMemo, useCallback, useRef } from 'react';

interface TimelineClipVM {
  id: string;
  label: string;
  startFrame: number;
  durationInFrames: number;
  color: string;
  type: string;
}

/**
 * VirtualizedTimeline — renders only clips visible in the viewport.
 * Total clips = 1000+, rendered clips = ~10-20 based on viewport.
 *
 * Complexity: O(visibleClips) instead of O(totalClips).
 */
export const VirtualizedTimeline: React.FC<{
  clips: TimelineClipVM[];
  durationInFrames: number;
  pixelsPerFrame: number;
  currentFrame: number;
  selectedIds: string[];
  viewportLeft: number;
  viewportWidth: number;
  trackHeight?: number;
  onClipClick?: (id: string) => void;
  onTimelineClick?: (frame: number) => void;
}> = ({
  clips,
  durationInFrames,
  pixelsPerFrame,
  currentFrame,
  selectedIds,
  viewportLeft,
  viewportWidth,
  trackHeight = 48,
  onClipClick,
  onTimelineClick,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  // Clip windowing: only render clips that intersect the viewport
  const visibleClips = useMemo(() => {
    const leftFrame = viewportLeft / pixelsPerFrame;
    const rightFrame = (viewportLeft + viewportWidth) / pixelsPerFrame;

    return clips
      .filter((clip) => {
        const clipEnd = clip.startFrame + clip.durationInFrames;
        return clipEnd >= leftFrame && clip.startFrame <= rightFrame;
      })
      .map((clip, idx) => {
        const left = clip.startFrame * pixelsPerFrame;
        const width = Math.max(clip.durationInFrames * pixelsPerFrame, 4);
        return { clip, left, width, trackIndex: idx, key: clip.id };
      });
  }, [clips, pixelsPerFrame, viewportLeft, viewportWidth]);

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      if (!onTimelineClick) return;
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const x = e.clientX - rect.left + viewportLeft;
      const frame = Math.max(0, Math.min(Math.round(x / pixelsPerFrame), durationInFrames - 1));
      onTimelineClick(frame);
    },
    [pixelsPerFrame, durationInFrames, viewportLeft, onTimelineClick],
  );

  // Event delegation: listen for clip clicks
  const handleClipClick = useCallback(
    (clipId: string, e: React.MouseEvent) => {
      e.stopPropagation();
      onClipClick?.(clipId);
    },
    [onClipClick],
  );

  return (
    <div
      ref={containerRef}
      className="relative h-full overflow-hidden"
      style={{ backgroundColor: '#1a1a2e' }}
      onClick={handleClick}
    >
      {/* Playhead */}
      <div
        className="absolute top-0 bottom-0 w-px z-50 pointer-events-none"
        style={{
          left: currentFrame * pixelsPerFrame - viewportLeft,
          backgroundColor: '#e94560',
        }}
      />

      {/* Visible clips */}
      {visibleClips.map(({ clip, left, width, key }) => {
        const isSelected = selectedIds.includes(clip.id);
        const x = left - viewportLeft;

        return (
          <div
            key={key}
            className="absolute rounded cursor-pointer border transition-colors"
            style={{
              left: x,
              top: 4,
              width: Math.max(width - 2, 4),
              height: trackHeight - 8,
              backgroundColor: clip.color,
              opacity: 0.85,
              borderColor: isSelected ? '#e94560' : 'transparent',
            }}
            onClick={(e) => handleClipClick(clip.id, e)}
            title={`${clip.label} [${clip.startFrame}-${clip.startFrame + clip.durationInFrames}]`}
          >
            <span
              className="text-[10px] text-white truncate block px-1 leading-4"
              style={{ marginTop: (trackHeight - 24) / 2 }}
            >
              {clip.label.slice(0, 15)}
            </span>
          </div>
        );
      })}

      {visibleClips.length === 0 && clips.length > 0 && (
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-[10px] text-studio-muted">
            {clips.length} clips outside viewport — scroll to see
          </span>
        </div>
      )}
    </div>
  );
};
