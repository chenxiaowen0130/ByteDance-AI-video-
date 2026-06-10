'use client';

import React, { useEffect } from 'react';
import { useStudioStore } from '@/stores/studio-store';
import type { Toast, ToastType } from '@/stores/studio-store';

// ── Toast item ────────────────────────────────────────────────

const TOAST_COLORS: Record<ToastType, string> = {
  info: 'border-blue-500 bg-blue-900/30 text-blue-200',
  success: 'border-green-500 bg-green-900/30 text-green-200',
  error: 'border-red-500 bg-red-900/30 text-red-200',
  warning: 'border-yellow-500 bg-yellow-900/30 text-yellow-200',
};

const TOAST_ICONS: Record<ToastType, string> = {
  info: 'ℹ',
  success: '✓',
  error: '✕',
  warning: '⚠',
};

const ToastItem: React.FC<{ toast: Toast }> = ({ toast }) => {
  const removeToast = useStudioStore((s) => s.removeToast);
  const timeoutMs = toast.durationMs ?? 4000;

  // Auto-dismiss after default (4s) or toast-specific duration.
  useEffect(() => {
    const t = setTimeout(() => removeToast(toast.id), timeoutMs);
    return () => clearTimeout(t);
  }, [toast.id, removeToast, timeoutMs]);

  const handleAction = () => {
    try {
      toast.onAction?.();
    } finally {
      removeToast(toast.id);
    }
  };

  return (
    <div
      className={`flex items-start gap-2 px-3 py-2 rounded border text-xs max-w-xs shadow-lg ${TOAST_COLORS[toast.type]}`}
    >
      <span className="shrink-0 font-bold">{TOAST_ICONS[toast.type]}</span>
      <span className="flex-1 leading-relaxed">{toast.message}</span>
      {toast.actionLabel && toast.onAction && (
        <button
          onClick={handleAction}
          className="shrink-0 ml-1 px-1.5 py-0.5 rounded border border-current/40 text-[10px] font-semibold opacity-90 hover:opacity-100"
        >
          {toast.actionLabel}
        </button>
      )}
      <button
        onClick={() => removeToast(toast.id)}
        className="shrink-0 opacity-60 hover:opacity-100 ml-1"
        aria-label="dismiss"
      >
        ×
      </button>
    </div>
  );
};

// ── Toast container ───────────────────────────────────────────

export const ToastContainer: React.FC = () => {
  const toasts = useStudioStore((s) => s.toasts);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[9999] flex flex-col gap-2 pointer-events-none">
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto">
          <ToastItem toast={t} />
        </div>
      ))}
    </div>
  );
};
