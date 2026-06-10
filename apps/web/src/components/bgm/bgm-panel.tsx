'use client';

import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useStudioStore } from '@/stores/studio-store';
import {
  bgmApi,
  BGM_MOOD_LABELS,
  type BgmTrack,
  type BgmMood,
  type BgmAssignmentResult,
} from '@/lib/api';

// ── Mood Tab Bar ───────────────────────────────────────────────

const MOOD_TABS: Array<{ value: BgmMood | 'all'; label: string }> = [
  { value: 'all',         label: '全部' },
  { value: 'energetic',   label: BGM_MOOD_LABELS['energetic'] },
  { value: 'calm',        label: BGM_MOOD_LABELS['calm'] },
  { value: 'emotional',   label: BGM_MOOD_LABELS['emotional'] },
  { value: 'professional',label: BGM_MOOD_LABELS['professional'] },
  { value: 'playful',     label: BGM_MOOD_LABELS['playful'] },
  { value: 'cinematic',   label: BGM_MOOD_LABELS['cinematic'] },
];

const MOOD_COLORS: Record<BgmMood, string> = {
  energetic:    'bg-orange-900/40 text-orange-400 border-orange-700',
  calm:         'bg-sky-900/40 text-sky-400 border-sky-700',
  emotional:    'bg-pink-900/40 text-pink-400 border-pink-700',
  professional: 'bg-zinc-700 text-zinc-300 border-zinc-500',
  playful:      'bg-yellow-900/40 text-yellow-400 border-yellow-700',
  cinematic:    'bg-purple-900/40 text-purple-400 border-purple-700',
};

// ── Track Card ─────────────────────────────────────────────────

function TrackCard({
  track,
  isSelected,
  onSelect,
  isPlaying,
  onTogglePreview,
}: {
  track: BgmTrack;
  isSelected: boolean;
  onSelect: (track: BgmTrack) => void;
  isPlaying: boolean;
  onTogglePreview: (track: BgmTrack) => void;
}) {
  const hasPreview = Boolean(track.previewUrl);

  return (
    <button
      onClick={() => onSelect(track)}
      className={`w-full text-left rounded-lg border p-3 transition-all ${
        isSelected
          ? 'border-indigo-500 bg-indigo-900/30 ring-1 ring-indigo-500'
          : 'border-zinc-700 bg-zinc-800 hover:border-zinc-500'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className={`text-xs px-1.5 py-0.5 rounded border ${MOOD_COLORS[track.mood]}`}>
              {BGM_MOOD_LABELS[track.mood]}
            </span>
            <span className="text-xs text-zinc-500">{track.genre}</span>
          </div>
          <p className="text-sm font-semibold text-zinc-100 truncate">{track.title}</p>
          <p className="text-xs text-zinc-500 mt-0.5">{track.artist}</p>
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          <div className="text-right">
            <p className="text-xs text-zinc-400 font-mono">{track.bpm} BPM</p>
            <p className="text-xs text-zinc-600">{track.durationSec}s</p>
          </div>
          {/* Preview button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (hasPreview) onTogglePreview(track);
            }}
            title={hasPreview ? (isPlaying ? 'Stop preview' : 'Play preview') : 'Preview not available'}
            disabled={!hasPreview}
            className={`w-6 h-6 flex items-center justify-center rounded transition-colors ${
              hasPreview
                ? isPlaying
                  ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                  : 'bg-zinc-700 text-zinc-300 hover:bg-zinc-600'
                : 'bg-zinc-800 text-zinc-600 cursor-not-allowed'
            }`}
          >
            {isPlaying ? (
              <svg viewBox="0 0 16 16" fill="currentColor" className="w-3 h-3">
                <rect x="3" y="2" width="3" height="12" rx="1" />
                <rect x="10" y="2" width="3" height="12" rx="1" />
              </svg>
            ) : (
              <svg viewBox="0 0 16 16" fill="currentColor" className="w-3 h-3">
                <path d="M5 3.5l8 4.5-8 4.5V3.5z" />
              </svg>
            )}
          </button>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {track.tags.slice(0, 4).map((tag) => (
          <span
            key={tag}
            className="text-xs px-1.5 py-0.5 rounded bg-zinc-700 text-zinc-400"
          >
            #{tag}
          </span>
        ))}
      </div>
      {isSelected && (
        <div className="mt-2 flex items-center gap-1 text-xs text-indigo-400">
          <span>✓</span>
          <span>已选配</span>
        </div>
      )}
    </button>
  );
}

// ── Volume & Fade Controls ─────────────────────────────────────

function MixControls({
  volume,
  fadeIn,
  fadeOut,
  onChange,
  disabled,
}: {
  volume: number;
  fadeIn: number;
  fadeOut: number;
  onChange: (key: 'volume' | 'fadeIn' | 'fadeOut', val: number) => void;
  disabled: boolean;
}) {
  return (
    <div className="space-y-3 p-3 rounded-lg bg-zinc-800 border border-zinc-700">
      <h3 className="text-xs font-semibold text-zinc-300">混音设置</h3>

      <div>
        <label className="flex justify-between text-xs text-zinc-400 mb-1">
          <span>BGM 音量</span>
          <span className="tabular-nums">{Math.round(volume * 100)}%</span>
        </label>
        <input
          type="range" min={0} max={1} step={0.05} value={volume}
          onChange={(e) => onChange('volume', parseFloat(e.target.value))}
          disabled={disabled}
          className="w-full accent-indigo-500 disabled:opacity-50"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="flex justify-between text-xs text-zinc-400 mb-1">
            <span>淡入</span>
            <span className="tabular-nums">{fadeIn}s</span>
          </label>
          <input
            type="range" min={0} max={10} step={1} value={fadeIn}
            onChange={(e) => onChange('fadeIn', parseInt(e.target.value))}
            disabled={disabled}
            className="w-full accent-indigo-500 disabled:opacity-50"
          />
        </div>
        <div>
          <label className="flex justify-between text-xs text-zinc-400 mb-1">
            <span>淡出</span>
            <span className="tabular-nums">{fadeOut}s</span>
          </label>
          <input
            type="range" min={0} max={10} step={1} value={fadeOut}
            onChange={(e) => onChange('fadeOut', parseInt(e.target.value))}
            disabled={disabled}
            className="w-full accent-indigo-500 disabled:opacity-50"
          />
        </div>
      </div>
    </div>
  );
}

// ── Main Panel ─────────────────────────────────────────────────

export function BgmPanel() {
  const serverScriptId = useStudioStore((s) => s.serverScriptId);
  const addToast = useStudioStore((s) => s.addToast);

  const [moodFilter, setMoodFilter] = useState<BgmMood | 'all'>('all');
  const [tracks, setTracks] = useState<BgmTrack[]>([]);
  const [suggested, setSuggested] = useState<BgmTrack[]>([]);
  const [assignment, setAssignment] = useState<BgmAssignmentResult | null>(null);
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const [volume, setVolume] = useState(0.35);
  const [fadeIn, setFadeIn] = useState(2);
  const [fadeOut, setFadeOut] = useState(3);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showSuggested, setShowSuggested] = useState(true);

  // Audio preview state
  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const handleTogglePreview = useCallback((track: BgmTrack) => {
    if (playingId === track.id) {
      // Stop
      audioRef.current?.pause();
      audioRef.current = null;
      setPlayingId(null);
    } else {
      // Stop current if any
      audioRef.current?.pause();
      const audio = new Audio(track.previewUrl);
      audio.volume = 0.6;
      audio.onended = () => setPlayingId(null);
      audio.play().catch(() => null);
      audioRef.current = audio;
      setPlayingId(track.id);
    }
  }, [playingId]);

  // Stop audio on unmount
  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  // Load library
  useEffect(() => {
    setLoading(true);
    const mood = moodFilter === 'all' ? undefined : moodFilter;
    bgmApi.getLibrary(mood)
      .then((res) => setTracks(res.tracks))
      .catch(() => null)
      .finally(() => setLoading(false));
  }, [moodFilter]);

  // Load assignment + suggestions when scriptId changes
  useEffect(() => {
    if (!serverScriptId) {
      setAssignment(null);
      setSelectedTrackId(null);
      setSuggested([]);
      return;
    }
    bgmApi.getAssignment(serverScriptId)
      .then((a) => {
        setAssignment(a);
        setSelectedTrackId(a.trackId);
        setVolume(a.volume);
        setFadeIn(a.fadeIn);
        setFadeOut(a.fadeOut);
      })
      .catch(() => null);

    bgmApi.getSuggestions(serverScriptId, 4)
      .then((res) => setSuggested(res.tracks))
      .catch(() => null);
  }, [serverScriptId]);

  const handleSelectTrack = useCallback((track: BgmTrack) => {
    setSelectedTrackId(track.id);
  }, []);

  const handleMixChange = useCallback((key: 'volume' | 'fadeIn' | 'fadeOut', val: number) => {
    if (key === 'volume') setVolume(val);
    if (key === 'fadeIn') setFadeIn(val);
    if (key === 'fadeOut') setFadeOut(val);
  }, []);

  const handleApply = useCallback(async () => {
    if (!serverScriptId || !selectedTrackId) return;
    setSaving(true);
    try {
      const result = await bgmApi.assign(serverScriptId, selectedTrackId, { volume, fadeIn, fadeOut });
      setAssignment(result);
      addToast(`已配乐：${result.track?.title ?? selectedTrackId}`, 'success');
    } catch (err) {
      addToast(err instanceof Error ? err.message : '配乐保存失败', 'error');
    } finally {
      setSaving(false);
    }
  }, [serverScriptId, selectedTrackId, volume, fadeIn, fadeOut, addToast]);

  const displayTracks = moodFilter === 'all' ? tracks : tracks;
  const selectedTrack = [...tracks, ...suggested].find((t) => t.id === selectedTrackId) ?? null;

  return (
    <div className="flex flex-col h-full bg-zinc-900 text-zinc-100">
      {/* Header */}
      <div className="px-4 py-3 border-b border-zinc-700 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold">BGM 配乐</h2>
          <p className="text-xs text-zinc-500 mt-0.5">为剧本选配背景音乐</p>
        </div>
        {assignment?.track && (
          <span className="text-xs text-emerald-400 bg-emerald-900/30 border border-emerald-700 px-2 py-0.5 rounded">
            ♫ {assignment.track.title}
          </span>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto">
        {!serverScriptId ? (
          <div className="text-center text-zinc-500 mt-12 px-4">
            <div className="text-3xl mb-2">🎵</div>
            <p className="text-sm">请先生成或加载剧本</p>
            <p className="text-xs mt-1 text-zinc-600">配乐将与剧本关联并用于渲染</p>
          </div>
        ) : (
          <div className="p-4 space-y-4">
            {/* Smart suggestions */}
            {suggested.length > 0 && (
              <div>
                <button
                  className="flex items-center gap-1 text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-2"
                  onClick={() => setShowSuggested((v) => !v)}
                >
                  ✨ 智能推荐
                  <span className="text-zinc-600">{showSuggested ? '▲' : '▼'}</span>
                </button>
                {showSuggested && (
                  <div className="space-y-2">
                    {suggested.map((track) => (
                      <TrackCard
                        key={track.id}
                        track={track}
                        isSelected={selectedTrackId === track.id}
                        onSelect={handleSelectTrack}
                        isPlaying={playingId === track.id}
                        onTogglePreview={handleTogglePreview}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Mood filter tabs */}
            <div>
              <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-2">全部曲库</p>
              <div className="flex flex-wrap gap-1 mb-3">
                {MOOD_TABS.map((tab) => (
                  <button
                    key={tab.value}
                    onClick={() => setMoodFilter(tab.value)}
                    className={`text-xs px-2 py-1 rounded-md transition-colors ${
                      moodFilter === tab.value
                        ? 'bg-indigo-600 text-white'
                        : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {loading ? (
                <div className="text-center py-6 text-zinc-500 text-xs">加载中…</div>
              ) : (
                <div className="space-y-2">
                  {displayTracks.map((track) => (
                    <TrackCard
                      key={track.id}
                      track={track}
                      isSelected={selectedTrackId === track.id}
                      onSelect={handleSelectTrack}
                      isPlaying={playingId === track.id}
                      onTogglePreview={handleTogglePreview}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Mix controls + Apply */}
            {selectedTrackId && (
              <div className="space-y-3">
                <MixControls
                  volume={volume}
                  fadeIn={fadeIn}
                  fadeOut={fadeOut}
                  onChange={handleMixChange}
                  disabled={saving}
                />

                {selectedTrack && (
                  <div className="rounded-lg bg-indigo-900/20 border border-indigo-700 p-3 flex items-center gap-3">
                    <span className="text-lg">♫</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-indigo-300 truncate">{selectedTrack.title}</p>
                      <p className="text-xs text-indigo-500">{selectedTrack.artist} · {selectedTrack.bpm} BPM</p>
                    </div>
                    <span className={`text-xs px-1.5 py-0.5 rounded border ${MOOD_COLORS[selectedTrack.mood]}`}>
                      {BGM_MOOD_LABELS[selectedTrack.mood]}
                    </span>
                  </div>
                )}

                <button
                  onClick={handleApply}
                  disabled={saving || !selectedTrackId}
                  className="w-full py-2 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  {saving ? '保存中…' : '应用配乐'}
                </button>
              </div>
            )}

            {/* Usage note */}
            <div className="rounded-lg bg-zinc-800 border border-zinc-600 p-3 text-xs text-zinc-500 space-y-1">
              <p className="font-semibold text-zinc-400">💡 配乐说明</p>
              <p>• 配乐信息随剧本保存至服务器</p>
              <p>• 渲染时可在导出设置中启用 BGM 混合</p>
              <p>• Mock 模式下无实际音频；接入版权音乐库后可预览</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
