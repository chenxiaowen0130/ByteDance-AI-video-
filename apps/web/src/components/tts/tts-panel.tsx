'use client';

import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useStudioStore } from '@/stores/studio-store';
import {
  ttsApi,
  VOICE_OPTIONS,
  VOICE_LANGUAGES,
  type VoiceOptionValue,
  type VoiceLanguage,
  type TtsJobResult,
  type TtsScene,
  API_BASE,
} from '@/lib/api';

// ── Scene Audio Row ────────────────────────────────────────────

function SceneAudioRow({
  scene,
}: {
  scene: TtsScene;
}) {
  return (
    <div className="rounded-lg bg-zinc-800 border border-zinc-700 p-3 space-y-2">
      <div className="flex items-start gap-2">
        <span className="mt-0.5 text-xs font-mono text-zinc-500 min-w-[1.5rem]">
          {scene.index + 1}
        </span>
        <p className="text-xs text-zinc-300 leading-relaxed flex-1 line-clamp-2">{scene.text}</p>
        {scene.status === 'failed' && (
          <span className="text-xs text-red-400 shrink-0">✖ 失败</span>
        )}
      </div>
      {scene.status === 'completed' && scene.audioUrl && (
        <audio
          controls
          preload="metadata"
          className="w-full h-8 [&::-webkit-media-controls]:h-8"
          src={scene.audioUrl.startsWith('/') ? `${API_BASE}${scene.audioUrl}` : scene.audioUrl}
        />
      )}
      {scene.status === 'completed' && !scene.audioUrl && (
        <p className="text-xs text-zinc-500 italic">Mock 模式 — 无实际音频文件</p>
      )}
      <p className="text-xs text-zinc-600">
        预计时长: {(scene.durationMs / 1000).toFixed(1)} s
      </p>
    </div>
  );
}

// ── SRT Preview ────────────────────────────────────────────────

function SrtPreview({ content, jobId }: { content: string; jobId: string }) {
  const [expanded, setExpanded] = useState(false);
  const lines = content.split('\n').slice(0, expanded ? undefined : 20);

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = ttsApi.getSrtUrl(jobId);
    a.download = `subtitles-${jobId.slice(0, 8)}.srt`;
    a.click();
  };

  return (
    <div className="rounded-lg bg-zinc-800 border border-zinc-700 overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 border-b border-zinc-700">
        <span className="text-xs font-semibold text-zinc-300">SRT 字幕预览</span>
        <div className="flex gap-2">
          <button
            className="text-xs text-zinc-400 hover:text-zinc-200 underline"
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? '收起' : '展开全部'}
          </button>
          <button
            className="text-xs px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white"
            onClick={handleDownload}
          >
            下载 .srt
          </button>
        </div>
      </div>
      <pre className="p-3 text-xs font-mono text-zinc-400 overflow-auto max-h-48 leading-relaxed whitespace-pre-wrap">
        {lines.join('\n')}
        {!expanded && content.split('\n').length > 20 && (
          <span className="text-zinc-600">…（更多）</span>
        )}
      </pre>
    </div>
  );
}

// ── Status indicator ───────────────────────────────────────────

function StatusDot({ status }: { status: TtsJobResult['status'] }) {
  const cfg: Record<TtsJobResult['status'], { color: string; label: string; spin?: boolean }> = {
    pending:      { color: 'bg-zinc-500',    label: '等待中' },
    synthesizing: { color: 'bg-yellow-400',  label: '合成中…', spin: true },
    completed:    { color: 'bg-emerald-400', label: '已完成' },
    failed:       { color: 'bg-red-400',     label: '失败' },
  };
  const { color, label, spin } = cfg[status];
  return (
    <span className="flex items-center gap-1.5 text-xs text-zinc-400">
      <span className={`w-2 h-2 rounded-full ${color} ${spin ? 'animate-pulse' : ''}`} />
      {label}
    </span>
  );
}

// ── Main Panel ─────────────────────────────────────────────────

export function TtsPanel() {
  const serverScriptId = useStudioStore((s) => s.serverScriptId);
  const addToast = useStudioStore((s) => s.addToast);

  const [voiceType, setVoiceType] = useState<VoiceOptionValue>('zh_female_shuangkuaisisi');
  const [selectedLang, setSelectedLang] = useState<VoiceLanguage>('zh');
  const [speedRatio, setSpeedRatio] = useState(1.0);
  const [job, setJob] = useState<TtsJobResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPoll = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  // Auto-load latest job when scriptId changes
  useEffect(() => {
    if (!serverScriptId) { setJob(null); return; }
    ttsApi.getLatest(serverScriptId).then(setJob).catch(() => null);
    return stopPoll;
  }, [serverScriptId, stopPoll]);

  // Poll when synthesizing
  useEffect(() => {
    if (job?.status === 'synthesizing') {
      pollRef.current = setInterval(async () => {
        try {
          const updated = await ttsApi.getJob(job.jobId);
          setJob(updated);
          if (updated.status !== 'synthesizing') {
            stopPoll();
            if (updated.status === 'completed') {
              addToast('配音合成完成', 'success');
            } else {
              addToast('配音合成失败', 'error');
            }
          }
        } catch { /* ignore */ }
      }, 2500);
    } else {
      stopPoll();
    }
    return stopPoll;
  }, [job?.status, job?.jobId, stopPoll, addToast]);

  const handleSynthesize = useCallback(async () => {
    if (!serverScriptId) {
      addToast('请先生成或加载剧本', 'warning');
      return;
    }
    setLoading(true);
    setError(null);
    stopPoll();
    try {
      const { jobId } = await ttsApi.synthesize(serverScriptId, voiceType, speedRatio);
      const initialJob: TtsJobResult = {
        jobId,
        scriptId: serverScriptId,
        voiceType,
        speedRatio,
        status: 'synthesizing',
        scenes: [],
        srtContent: '',
        createdAt: Date.now(),
        completedAt: null,
      };
      setJob(initialJob);
      addToast('配音合成中，请稍候…', 'info');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '合成失败';
      setError(msg);
      addToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [serverScriptId, voiceType, speedRatio, addToast, stopPoll]);

  const handleRetry = useCallback(async () => {
    if (!job?.jobId) return;
    setRetrying(true);
    setError(null);
    stopPoll();
    try {
      await ttsApi.retryJob(job.jobId);
      setJob((prev) => prev ? { ...prev, status: 'synthesizing' } : prev);
      addToast('重新合成中，请稍候…', 'info');
      // Poll will kick in via the synthesizing effect
    } catch (err) {
      const msg = err instanceof Error ? err.message : '重试失败';
      setError(msg);
      addToast(msg, 'error');
    } finally {
      setRetrying(false);
    }
  }, [job?.jobId, addToast, stopPoll]);

  const completedScenes = job?.scenes.filter((s) => s.status === 'completed') ?? [];
  const failedCount = job?.scenes.filter((s) => s.status === 'failed').length ?? 0;

  return (
    <div className="flex flex-col h-full bg-zinc-900 text-zinc-100">
      {/* Header */}
      <div className="px-4 py-3 border-b border-zinc-700 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold">配音 & 字幕</h2>
          <p className="text-xs text-zinc-500 mt-0.5">TTS 配音 + SRT 字幕一键生成</p>
        </div>
        {job && <StatusDot status={job.status} />}
      </div>

      {/* Controls */}
      <div className="px-4 py-3 border-b border-zinc-700 space-y-3">
        {/* Voice selector */}
        <div>
          <label className="block text-xs text-zinc-400 mb-1">配音声线</label>
          {/* Language tabs */}
          <div className="flex gap-1 mb-1.5">
            {VOICE_LANGUAGES.map((lang) => (
              <button
                key={lang.value}
                onClick={() => {
                  setSelectedLang(lang.value);
                  const first = VOICE_OPTIONS.find((v) => v.lang === lang.value);
                  if (first) setVoiceType(first.value);
                }}
                className={`px-2 py-0.5 rounded text-[10px] transition-colors ${
                  selectedLang === lang.value
                    ? 'bg-indigo-600 text-white'
                    : 'bg-zinc-700 text-zinc-400 hover:bg-zinc-600 hover:text-zinc-200'
                }`}
              >
                {lang.label}
              </button>
            ))}
          </div>
          <select
            value={voiceType}
            onChange={(e) => setVoiceType(e.target.value as VoiceOptionValue)}
            disabled={loading || job?.status === 'synthesizing'}
            className="w-full rounded-md bg-zinc-800 border border-zinc-600 text-xs text-zinc-200 px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
          >
            {VOICE_OPTIONS.filter((opt) => opt.lang === selectedLang).map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>

        {/* Speed slider */}
        <div>
          <label className="flex justify-between text-xs text-zinc-400 mb-1">
            <span>语速</span>
            <span className="tabular-nums">{speedRatio.toFixed(1)}×</span>
          </label>
          <input
            type="range"
            min={0.5}
            max={2.0}
            step={0.1}
            value={speedRatio}
            onChange={(e) => setSpeedRatio(parseFloat(e.target.value))}
            disabled={loading || job?.status === 'synthesizing'}
            className="w-full accent-indigo-500 disabled:opacity-50"
          />
          <div className="flex justify-between text-xs text-zinc-600 mt-0.5">
            <span>0.5×</span><span>1.0×</span><span>2.0×</span>
          </div>
        </div>

        <button
          onClick={handleSynthesize}
          disabled={loading || retrying || job?.status === 'synthesizing' || !serverScriptId}
          className="w-full py-2 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          {loading || job?.status === 'synthesizing' ? '合成中…' : '生成配音 & 字幕'}
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {!serverScriptId && (
          <div className="text-center text-zinc-500 mt-12">
            <div className="text-3xl mb-2">🎙️</div>
            <p className="text-sm">请先生成或加载剧本</p>
            <p className="text-xs mt-1 text-zinc-600">TTS 将根据每个分镜文本合成语音</p>
          </div>
        )}

        {error && (
          <div className="rounded-lg bg-red-900/30 border border-red-700 p-3 text-red-400 text-sm">
            {error}
          </div>
        )}

        {job?.status === 'synthesizing' && (
          <div className="space-y-3 py-4">
            <div className="flex flex-col items-center gap-3 text-zinc-400">
              <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
              <p className="text-sm">正在合成各分镜配音…</p>
            </div>
            {/* Step indicators */}
            <div className="space-y-1.5 px-2">
              {[
                { step: 1, label: '加载剧本分镜文本', done: true },
                { step: 2, label: '调用 TTS 引擎合成语音', done: false, active: true },
                { step: 3, label: '生成 SRT 字幕文件', done: false },
                { step: 4, label: '保存音频到服务器', done: false },
              ].map(({ step, label, done, active }) => (
                <div key={step} className="flex items-center gap-2 text-xs">
                  <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold shrink-0 ${
                    done ? 'bg-emerald-600 text-white' : active ? 'bg-indigo-600 text-white animate-pulse' : 'bg-zinc-700 text-zinc-500'
                  }`}>{done ? '✓' : step}</span>
                  <span className={done ? 'text-emerald-400' : active ? 'text-indigo-300' : 'text-zinc-600'}>{label}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {job && job.status !== 'synthesizing' && (
          <>
            {/* Retry failed job */}
            {job.status === 'failed' && (
              <div className="rounded-lg bg-red-900/20 border border-red-700 p-3 space-y-2">
                <p className="text-xs text-red-400 font-semibold">合成失败</p>
                <p className="text-xs text-red-500/80">部分或全部分镜语音合成时出错，可点击下方按钮重试。</p>
                <button
                  onClick={handleRetry}
                  disabled={retrying}
                  className="w-full py-1.5 rounded-md text-xs font-semibold bg-red-700 hover:bg-red-600 disabled:opacity-40 transition-colors"
                >
                  {retrying ? '重试中…' : '🔁 重新合成'}
                </button>
              </div>
            )}

            {/* Summary */}
            {job.scenes.length > 0 && (
              <div className="flex gap-3 text-xs flex-wrap">
                <span className="px-2 py-1 rounded-md bg-emerald-900/30 text-emerald-400 border border-emerald-700">
                  ✓ {completedScenes.length} 分镜已合成
                </span>
                {failedCount > 0 && (
                  <span className="px-2 py-1 rounded-md bg-red-900/30 text-red-400 border border-red-700">
                    ✖ {failedCount} 失败
                  </span>
                )}
              </div>
            )}

            {/* Scene audio list */}
            {job.scenes.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wide">分镜配音</h3>
                {job.scenes.map((scene) => (
                  <SceneAudioRow key={scene.index} scene={scene} />
                ))}
              </div>
            )}

            {/* SRT preview */}
            {job.srtContent && (
              <div>
                <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-2">字幕文件</h3>
                <SrtPreview content={job.srtContent} jobId={job.jobId} />
              </div>
            )}

            {/* Usage tips */}
            {job.status === 'completed' && (
              <div className="rounded-lg bg-zinc-800 border border-zinc-600 p-3 text-xs text-zinc-400 space-y-1">
                <p className="font-semibold text-zinc-300">💡 使用说明</p>
                <p>• 点击每个分镜的播放器预听配音效果</p>
                <p>• 下载 .srt 文件可导入 CapCut、Premiere 等剪辑软件</p>
                <p>• 在 Mock 模式下无实际音频；配置 VOLC_ACCESS_KEY_ID + VOLC_TTS_APP_ID 后获取真实配音</p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
