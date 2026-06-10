'use client';

import { useCallback, useRef } from 'react';

interface ToastMessage {
  id: string;
  message: string;
  type: 'info' | 'success' | 'error';
  timestamp: number;
  count: number;
}

/**
 * Toast dedup hook — consecutive identical toasts are merged into
 * "Generated 3 scripts" instead of stacking 3 separate toasts.
 */
export function useToastDedup(
  addToast: (msg: string, type: ToastMessage['type']) => void,
  updateToast: (id: string, msg: string) => void,
) {
  const lastToast = useRef<ToastMessage | null>(null);
  const DEDUP_WINDOW_MS = 2000;

  const show = useCallback(
    (message: string, type: ToastMessage['type'] = 'info') => {
      const now = Date.now();
      const prev = lastToast.current;

      if (prev && prev.message === message && now - prev.timestamp < DEDUP_WINDOW_MS) {
        prev.count += 1;
        prev.timestamp = now;
        updateToast(prev.id, `${message} (×${prev.count})`);
      } else {
        const id = `toast-${now}-${Math.random().toString(36).slice(2, 7)}`;
        lastToast.current = { id, message, type, timestamp: now, count: 1 };
        addToast(message, type);
      }
    },
    [addToast, updateToast],
  );

  return { show };
}
