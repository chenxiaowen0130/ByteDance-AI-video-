'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useStudioStore } from '@/stores/studio-store';
import {
  clipApi,
  CLIP_TRANSITION_LABELS,
  type ClipEntry,
  type ClipAssemblyPlan,
} from '@/lib/api';

// ── Helpers ────────────────────────────────────────────────────

function framesToSeconds(frames: number, fps = 30) {
  return (frames / fps).toFixed(1);
}

function scoreBar(score: number) {
  const pct = Math.round(score * 100);
  const color =
    pct >= 70 ? 'bg-emerald-500' : pct >= 40 ? 'bg-yellow-500' : 'bg-red-500';
  return (
    <div className="flex items-center gap-1.5">
      <div className="flex-1 h-1.5 bg-zinc-700 rounded-full overflow-hidden">
        <div className={`h-full ${color} rounded-full`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs text-zinc-500 tabular-nums w-6">{pct}%</span>
    </div>
  );
}

// ── Clip Card ──────────────────────────────────────────────────

function ClipCard({ clip, index }: { clip: ClipEntry; index: number }) {
  const hasAsset = clip.assetId !== null;
  const isPlaceholder = clip.assetType === 'placeholder' || !hasAsset;

  return (
    <div className="rounded-lg border border-zinc-700 bg-zinc-800 overflow-hidden">
      {/* Thumbnail row */}
      <div className="flex items-stretch gap-0">
        {/* Thumbnail */}
        <div
          className={`w-20 h-16 shrink-0 flex items-center justify-center text-2xl ${
            isPlaceholder
              ? 'bg-zinc-700 text-zinc-500'
              : clip.assetType === 'video'
              ? 'bg-zinc-900 text-blue-400'
              : 'bg-zinc-900 text-purple-400'
          }`}
        >
          {isPlaceholder ? '🔲' : clip.assetType === 'video' ? '🎬' : '🖼️'}
        </div>

        {/* Info */}
        <div className="flex-1 p-2 min-w-0">
          <div className="flex items-center gap-1.5 mb-1">
            <span className="text-xs font-bold text-zinc-400 tabular-nums">
              #{index + 1}
            </span>
            <span className="text-xs font-semibold text-zinc-100 truncate">
              {clip.sceneTitle}
            </span>
          </div>
          <p className="text-xs text-zinc-500 line-clamp-2 mb-1.5">
            {clip.sceneDescription}
          </p>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs px-1.5 py-0.5 rounded bg-zinc-700 text-zinc-300">
              {framesToSeconds(clip.durationFrames)}s
            </span>
            {clip.transitionDurationFrames > 0 && (
              <span className="text-xs px-1.5 py-0.5 rounded bg-indigo-900/50 text-indigo-300 border border-indigo-700">
                {CLIP_TRANSITION_LABELS[clip.transition]}
              </span>
            )}
            {isPlaceholder && (
              <span className="text-xs px-1.5 py-0.5 rounded bg-amber-900/40 text-amber-400 border border-amber-700">
                待生成
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Match info */}
      <div className="px-3 pb-2">
        {!isPlaceholder ? (
          <div className="space-y-1">
            {scoreBar(clip.matchScore)}
            <p className="text-xs text-zinc-500 truncate">{clip.matchReason}</p>
          </div>
        ) : (
          <p className="text-xs text-amber-500/80">{clip.matchReason}</p>
        )}
      </div>
    </div>
  );
}

// ── Summary Bar ────────────────────────────────────────────────

function PlanSummary({ plan }: { plan: ClipAssemblyPlan }) {
  const totalSec = framesToSeconds(plan.totalDurationFrames);
  const needGenCount = plan.clips.filter((c) => c.needsGeneration).length;
  const matchedCount = plan.clips.length - needGenCount;

  return (
    <div className="rounded-lg bg-zinc-800 border border-zinc-700 p-3 space-y-2">
      <div className="grid grid-cols-3 gap-2 text-center">
        <div>
          <p className="text-lg font-bold text-zinc-100">{plan.clips.length}</p>
          <p className="text-xs text-zinc-500">分镜</p>
        </div>
        <div>
          <p className="text-lg font-bold text-indigo-400">{totalSec}s</p>
          <p className="text-xs text-zinc-500">总时长</p>
        </div>
        <div>
          <p className={`text-lg font-bold ${needGenCount > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
            {needGenCount > 0 ? `${needGenCount} 待生成` : '✓ 完整'}
          </p>
          <p className="text-xs text-zinc-500">{matchedCount} 已匹配</p>
        </div>
      </div>
      <p className="text-xs text-zinc-400">{plan.summary}</p>
      {plan.suggestedBgmMood && (
        <p className="text-xs text-zinc-500">
          🎵 推荐 BGM 风格：
          <span className="text-indigo-400 ml-1">{plan.suggestedBgmMood}</span>
        </p>
      )}
    </div>
  );
}

// ── Main Panel ─────────────────────────────────────────────────

export function ClipAssemblyPanel() {
  const serverScriptId = useStudioStore((s) => s.serverScriptId);
  const addToast = useStudioStore((s) => s.addToast);
  const applyClipPlan = useStudioStore((s) => s.applyClipPlan);

  const [assembling, setAssembling] = useState(false);
  const [plan, setPlan] = useState<ClipAssemblyPlan | null>(null);
  const [status, setStatus] = useState<'idle' | 'assembling' | 'completed' | 'failed'>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const startPolling = useCallback(
    (scriptId: string) => {
      stopPolling();
      pollRef.current = setInterval(async () => {
        try {
          const res = await clipApi.getPlan(scriptId);
          if (res.status === 'completed') {
            stopPolling();
            setAssembling(false);
            setStatus('completed');
            setPlan(res.plan);
          } else if (res.status === 'failed') {
            stopPolling();
            setAssembling(false);
            setStatus('failed');
            setErrorMsg(res.errorMessage ?? '智能剪辑失败');
          }
        } catch {
          /* poll errors are transient */
        }
      }, 2000);
    },
    [stopPolling],
  );

  // Try loading existing plan on script change
  useEffect(() => {
    stopPolling();
    if (!serverScriptId) {
      setPlan(null);
      setStatus('idle');
      return;
    }
    clipApi
      .getPlan(serverScriptId)
      .then((res) => {
        if (res.status === 'completed' && res.plan) {
          setPlan(res.plan);
          setStatus('completed');
        } else if (res.status === 'assembling') {
          setStatus('assembling');
          setAssembling(true);
          startPolling(serverScriptId);
        }
      })
      .catch(() => {
        /* no existing plan */
      });
    return () => stopPolling();
  }, [serverScriptId, startPolling, stopPolling]);

  const handleAssemble = useCallback(async () => {
    if (!serverScriptId) return;
    setAssembling(true);
    setStatus('assembling');
    setErrorMsg('');
    try {
      await clipApi.assemble(serverScriptId);
      startPolling(serverScriptId);
    } catch (err) {
      setAssembling(false);
      setStatus('failed');
      const msg = err instanceof Error ? err.message : '启动失败';
      setErrorMsg(msg);
      addToast(msg, 'error');
    }
  }, [serverScriptId, startPolling, addToast]);

  const handleApplyToTimeline = useCallback(() => {
    if (!plan) return;
    applyClipPlan(
      plan.clips.map((c) => ({
        sceneIndex: c.sceneIndex,
        durationFrames: c.durationFrames,
        transition: c.transition,
      })),
    );
    addToast(`已应用 ${plan.clips.length} 个分镜剪辑方案，请查看分镜面板`, 'success');
  }, [plan, applyClipPlan, addToast]);

  return (
    <div className="flex flex-col h-full bg-zinc-900 text-zinc-100">
      {/* Header */}
      <div className="px-4 py-3 border-b border-zinc-700">
        <h2 className="text-sm font-semibold">智能剪辑 Agent</h2>
        <p className="text-xs text-zinc-500 mt-0.5">AI 自动为每个分镜匹配素材并生成剪辑方案</p>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {!serverScriptId ? (
          <div className="text-center text-zinc-500 mt-12">
            <div className="text-3xl mb-2">✂️</div>
            <p className="text-sm">请先生成或加载剧本</p>
            <p className="text-xs mt-1 text-zinc-600">智能剪辑需要剧本的分镜脚本</p>
          </div>
        ) : (
          <>
            {/* Trigger */}
            <button
              onClick={handleAssemble}
              disabled={assembling}
              className="w-full py-2.5 rounded-md text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
            >
              {assembling ? (
                <>
                  <span className="animate-spin inline-block text-base">⟳</span>
                  AI 正在分析分镜…
                </>
              ) : plan ? (
                '重新生成剪辑方案'
              ) : (
                '开始智能剪辑'
              )}
            </button>

            {/* Error */}
            {status === 'failed' && (
              <div className="rounded-lg bg-red-900/30 border border-red-700 p-3 text-xs text-red-400">
                {errorMsg || '智能剪辑失败，请重试'}
              </div>
            )}

            {/* Plan */}
            {plan && status === 'completed' && (
              <>
                <PlanSummary plan={plan} />

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wide">
                    分镜剪辑详情
                  </p>
                  {plan.clips.map((clip, i) => (
                    <ClipCard key={clip.sceneIndex} clip={clip} index={i} />
                  ))}
                </div>

                <button
                  onClick={handleApplyToTimeline}
                  className="w-full py-2 rounded-md text-xs font-semibold bg-emerald-700 hover:bg-emerald-600 transition-colors"
                >
                  应用到时间轴
                </button>
              </>
            )}

            {/* Tips */}
            <div className="rounded-lg bg-zinc-800 border border-zinc-600 p-3 text-xs text-zinc-500 space-y-1">
              <p className="font-semibold text-zinc-400">💡 智能剪辑说明</p>
              <p>• Agent 读取分镜脚本并从素材库匹配最佳素材</p>
              <p>• "待生成"标记表示该场景需先通过图生视频创建素材</p>
              <p>• 匹配分数越高代表素材与场景描述越吻合</p>
              <p>• Mock 模式下 LLM 使用内置模拟，真实模型效果更佳</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
