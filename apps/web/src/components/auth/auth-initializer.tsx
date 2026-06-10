'use client';

import { useEffect } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { setAccessToken, setRefreshTokenCallback } from '@/lib/api';
import { authClient } from '@/lib/auth-client';

/**
 * Initializes auth state on app load:
 *  - Restores token from Zustand persist (localStorage)
 *  - Injects token into api.ts for fetch calls
 *  - Registers the token-refresh callback for automatic 401 recovery
 *  - Sets loading to false once hydration is complete
 */
export function AuthInitializer({ children }: { children: React.ReactNode }) {
  const { tokens, isAuthenticated, setLoading } = useAuthStore();

  useEffect(() => {
    if (isAuthenticated && tokens?.accessToken) {
      setAccessToken(tokens.accessToken);
      // Wire transparent refresh so any apiFetch 401 auto-retries
      setRefreshTokenCallback(() => authClient.refreshToken());
    } else {
      setAccessToken(null);
      setRefreshTokenCallback(null);
    }
    setLoading(false);
  }, [isAuthenticated, tokens, setLoading]);

  return <>{children}</>;
}
