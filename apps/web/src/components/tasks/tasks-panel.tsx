'use client';

import React, { useEffect, useRef, useState } from 'react';
import { tasksApi, type TasksProgress } from '@/lib/api';

// ── Helpers ───────────────────────────────────────────────────

function relativeTime(ms: number): string {
  const diff = Date.now() - ms;
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  return `${Math.floor(diff / 86_400_000)} 天前`;
}

type JobStatus = string;

function StatusDot({ status }: { status: JobStatus }) {
  const active = ['queued', 'running', 'pending', 'synthesizing', 'assembling', 'generating'].includes(status);
  const failed = ['failed', 'error'].includes(status);
  const done = status === 'completed';

  if (active) {
    return (
      <span className="inline-flex w-2 h-2 rounded-full bg-sky-400 animate-pulse shrink-0" />
    );
  }
  if (failed) return <span className="inline-flex w-2 h-2 rounded-full bg-red-400 shrink-0" />;
  if (done) return <span className="inline-flex w-2 h-2 rounded-full bg-emerald-400 shrink-0" />;
  return <span className="inline-flex w-2 h-2 rounded-full bg-studio-border shrink-0" />;
}

function StatusLabel({ status }: { status: JobStatus }) {
  const MAP: Record<string, string> = {
    queued: '排队中',
    running: '渲染中',
    pending: '等待中',
    synthesizing: '合成中',
    assembling: '剪辑中',
    generating: '生成中',
    completed: '已完成',
    failed: '失败',
    cancelled: '已取消',
  };
  return <span>{MAP[status] ?? status}</span>;
}

// ── Section ───────────────────────────────────────────────────

interface TaskRowProps {
  id: string;
  label: string;
  status: string;
  sub?: string;
  progress?: number;
  time: number;
}

const TaskRow: React.FC<TaskRowProps> = ({ id, label, status, sub, progress, time }) => (
  <div className="flex items-start gap-2 py-1.5 border-b border-studio-border/30 last:border-0">
    <StatusDot status={status} />
    <div className="flex-1 min-w-0">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[10px] text-studio-text truncate" title={id}>{label}</span>
        <span className="text-[9px] text-studio-muted shrink-0">
          <StatusLabel status={status} />
        </span>
      </div>
      {sub && <p className="text-[9px] text-studio-muted truncate mt-0.5">{sub}</p>}
      {typeof progress === 'number' && progress > 0 && progress < 1 && (
        <div className="mt-1 h-0.5 rounded-full bg-studio-border overflow-hidden">
          <div
            className="h-full bg-sky-400 transition-all duration-500"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>
      )}
      <span className="text-[9px] text-studio-muted/60">{relativeTime(time)}</span>
    </div>
  </div>
);

// ── Section wrapper ───────────────────────────────────────────

const Section: React.FC<{ icon: string; title: string; count: number; children: React.ReactNode }> = ({
  icon, title, count, children,
}) => {
  const [open, setOpen] = useState(true);
  return (
    <div className="rounded-lg border border-studio-border bg-studio-surface overflow-hidden">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-2.5 py-1.5 text-left hover:bg-studio-bg/30 transition-colors"
      >
        <span className="text-[9px] font-semibold text-studio-muted uppercase tracking-wider">
          {icon} {title}
        </span>
        <span className="flex items-center gap-1">
          <span className="text-[9px] text-studio-muted">{count}</span>
          <span className="text-[9px] text-studio-muted">{open ? '▲' : '▼'}</span>
        </span>
      </button>
      {open && <div className="px-2.5 pb-1.5">{children}</div>}
    </div>
  );
};

// ── TasksPanel ────────────────────────────────────────────────

export const TasksPanel: React.FC = () => {
  const [data, setData] = useState<TasksProgress | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchProgress = async () => {
    try {
      const result = await tasksApi.getProgress(8);
      setData(result);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tasks');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchProgress();
    intervalRef.current = setInterval(() => void fetchProgress(), 3000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-24 gap-2">
        <div className="w-4 h-4 border-2 border-studio-accent border-t-transparent rounded-full animate-spin" />
        <span className="text-[10px] text-studio-muted">加载中…</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-3">
        <p className="text-[10px] text-red-400">{error}</p>
        <button
          onClick={() => void fetchProgress()}
          className="mt-1.5 text-[10px] text-sky-400 hover:underline"
        >
          重试
        </button>
      </div>
    );
  }

  if (!data) return null;

  const { scripts, ttsJobs, renderJobs, clipPlans, activeCount } = data;
  const allEmpty = scripts.length + ttsJobs.length + renderJobs.length + clipPlans.length === 0;

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between mb-1">
        <h3 className="text-[10px] font-semibold text-studio-muted uppercase tracking-wider">
          ⚡ 任务进度
        </h3>
        <div className="flex items-center gap-1.5">
          {activeCount > 0 && (
            <span className="flex items-center gap-1 text-[9px] text-sky-400">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
              {activeCount} 进行中
            </span>
          )}
          <span className="text-[9px] text-studio-muted/50">3s 自动刷新</span>
        </div>
      </div>

      {allEmpty && (
        <div className="text-center py-8">
          <span className="text-2xl opacity-25">🕐</span>
          <p className="text-[10px] text-studio-muted mt-2">暂无任务记录</p>
        </div>
      )}

      {/* Script generation */}
      {scripts.length > 0 && (
        <Section icon="📝" title="剧本生成" count={scripts.length}>
          {scripts.map((s) => (
            <TaskRow
              key={s.id}
              id={s.id}
              label={s.prompt ? s.prompt.slice(0, 40) : s.id.slice(0, 8)}
              status={s.status ?? 'unknown'}
              sub={s.errorMessage ?? undefined}
              time={s.updatedAt ?? s.createdAt}
            />
          ))}
        </Section>
      )}

      {/* TTS jobs */}
      {ttsJobs.length > 0 && (
        <Section icon="🎤" title="TTS 配音" count={ttsJobs.length}>
          {ttsJobs.map((j) => (
            <TaskRow
              key={j.id}
              id={j.id}
              label={`配音 · ${j.scriptId.slice(0, 8)}`}
              status={j.status ?? 'unknown'}
              time={j.completedAt ?? j.createdAt}
            />
          ))}
        </Section>
      )}

      {/* Render jobs */}
      {renderJobs.length > 0 && (
        <Section icon="🎥" title="视频渲染" count={renderJobs.length}>
          {renderJobs.map((r) => (
            <TaskRow
              key={r.id}
              id={r.id}
              label={`渲染 · ${r.id.slice(0, 8)}`}
              status={r.status}
              sub={
                r.status === 'completed' && r.publicUrl
                  ? '已完成 · 可下载'
                  : r.errorMessage ?? (r.retryCount > 0 ? `重试 ${r.retryCount}×` : undefined)
              }
              progress={r.status === 'running' ? r.progress : undefined}
              time={r.completedAt ?? r.createdAt}
            />
          ))}
        </Section>
      )}

      {/* Clip plans */}
      {clipPlans.length > 0 && (
        <Section icon="✂️" title="智能剪辑" count={clipPlans.length}>
          {clipPlans.map((cp) => (
            <TaskRow
              key={cp.id}
              id={cp.id}
              label={`剪辑方案 · ${cp.scriptId.slice(0, 8)}`}
              status={cp.status}
              sub={cp.errorMessage ?? undefined}
              time={cp.updatedAt ?? cp.createdAt}
            />
          ))}
        </Section>
      )}
    </div>
  );
};
