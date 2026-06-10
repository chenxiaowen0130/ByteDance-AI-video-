'use client';

import React, { useState, useCallback } from 'react';

interface Keyframe { frame: number; value: number; easing: string | null }

/**
 * Keyframe Curve Editor — visual bezier curve inspector for animation tracks.
 * Minimal implementation showing the curve graph and data.
 */
export const CurveEditor: React.FC<{
  tracks: Array<{ property: string; keyframes: Keyframe[]; interpolation: string; color: string }>;
  durationInFrames: number;
}> = ({ tracks, durationInFrames }) => {
  const [selectedTrack, setSelectedTrack] = useState(0);
  const track = tracks[selectedTrack];

  const width = 300;
  const height = 120;
  const padding = 10;

  const valueToY = useCallback(
    (v: number) => height - padding - (v * (height - padding * 2)),
    [height, padding],
  );

  const frameToX = useCallback(
    (f: number) => padding + (f / durationInFrames) * (width - padding * 2),
    [width, padding, durationInFrames],
  );

  return (
    <div className="select-none bg-studio-surface rounded border border-studio-border p-2">
      <h3 className="text-[10px] font-semibold text-studio-muted uppercase mb-2">Curve Editor</h3>

      {/* Track tabs */}
      <div className="flex gap-1 mb-2">
        {tracks.map((t, i) => (
          <button
            key={i}
            onClick={() => setSelectedTrack(i)}
            className="px-2 py-0.5 text-[9px] rounded"
            style={{
              backgroundColor: i === selectedTrack ? t.color : 'transparent',
              color: '#fff',
              border: `1px solid ${t.color}`,
            }}
          >
            {t.property.split('.').pop()}
          </button>
        ))}
      </div>

      {/* Curve graph */}
      {track && (
        <svg width={width} height={height} className="bg-studio-bg rounded">
          {/* Grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((v, i) => (
            <line
              key={`h${i}`}
              x1={padding} y1={valueToY(v)}
              x2={width - padding} y2={valueToY(v)}
              stroke="#2a2a4a" strokeWidth={0.5}
            />
          ))}
          {Array.from({ length: 6 }).map((_, i) => {
            const x = padding + (i / 5) * (width - padding * 2);
            return <line key={`v${i}`} x1={x} y1={padding} x2={x} y2={height - padding} stroke="#2a2a4a" strokeWidth={0.5} />;
          })}

          {/* Curve paths */}
          <CurvePath
            keyframes={track.keyframes}
            durationInFrames={durationInFrames}
            interpolation={track.interpolation}
            frameToX={frameToX}
            valueToY={valueToY}
            width={width}
            height={height}
          />

          {/* Keyframe handles */}
          {track.keyframes.map((kf, i) => (
            <circle
              key={i}
              cx={frameToX(kf.frame)}
              cy={valueToY(kf.value)}
              r={3}
              fill="#e94560"
              stroke="#fff"
              strokeWidth={1}
              style={{ cursor: 'pointer' }}
            />
          ))}
        </svg>
      )}

      {/* Keyframe data */}
      {track && (
        <div className="mt-2 space-y-0.5">
          {track.keyframes.map((kf, i) => (
            <div key={i} className="flex items-center gap-2 text-[9px] text-studio-muted">
              <span className="w-12 font-mono">Frame {kf.frame}</span>
              <span className="w-16 font-mono">Value {kf.value.toFixed(2)}</span>
              <span>{track.interpolation}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const CurvePath: React.FC<{
  keyframes: Keyframe[];
  durationInFrames: number;
  interpolation: string;
  frameToX: (f: number) => number;
  valueToY: (v: number) => number;
  width: number;
  height: number;
}> = ({ keyframes, interpolation, frameToX, valueToY }) => {
  if (keyframes.length < 2) return null;
  const sorted = [...keyframes].sort((a, b) => a.frame - b.frame);

  if (interpolation === 'hold') {
    // Step curve
    let d = `M ${frameToX(sorted[0].frame)} ${valueToY(sorted[0].value)}`;
    for (let i = 1; i < sorted.length; i++) {
      const currX = frameToX(sorted[i].frame);
      d += ` L ${currX} ${valueToY(sorted[i - 1].value)}`;
      d += ` L ${currX} ${valueToY(sorted[i].value)}`;
    }
    return <path d={d} fill="none" stroke="#e94560" strokeWidth={1.5} />;
  }

  // Linear or bezier
  let d = `M ${frameToX(sorted[0].frame)} ${valueToY(sorted[0].value)}`;
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];

    if (interpolation === 'bezier' && prev.easing) {
      const cp1x = frameToX(prev.frame) + (frameToX(curr.frame) - frameToX(prev.frame)) * 0.33;
      const cp1y = valueToY(prev.value);
      const cp2x = frameToX(curr.frame) - (frameToX(curr.frame) - frameToX(prev.frame)) * 0.33;
      const cp2y = valueToY(curr.value);
      d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${frameToX(curr.frame)} ${valueToY(curr.value)}`;
    } else {
      d += ` L ${frameToX(curr.frame)} ${valueToY(curr.value)}`;
    }
  }
  return <path d={d} fill="none" stroke="#e94560" strokeWidth={1.5} />;
};
