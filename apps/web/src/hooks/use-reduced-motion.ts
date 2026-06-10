'use client';

import { useEffect, useState } from 'react';

/**
 * Detects the user's prefers-reduced-motion setting.
 * Returns true when animations should be disabled.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);

    function onChange(e: MediaQueryListEvent) {
      setReduced(e.matches);
    }

    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}
