import { useAuthStore } from '../stores/auth-store';
import { setAccessToken, setRefreshTokenCallback, authApi } from './api';

function setAuthCookie(token: string): void {
  if (typeof document !== 'undefined') {
    document.cookie = `aigc_token=${token}; path=/; max-age=86400; SameSite=Lax`;
  }
}

function clearAuthCookie(): void {
  if (typeof document !== 'undefined') {
    document.cookie = 'aigc_token=; path=/; max-age=0';
  }
}

class AuthClient {
  async register(email: string, password: string) {
    return authApi.register(email, password);
  }

  async login(email: string, password: string) {
    const data = await authApi.login(email, password);
    useAuthStore.getState().setAuth(data.user, {
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
    });
    setAccessToken(data.accessToken);
    setAuthCookie(data.accessToken);
    // Wire transparent 401 recovery into the main API fetch layer
    setRefreshTokenCallback(() => this.refreshToken());
    return data;
  }

  async refreshToken(): Promise<string | null> {
    const { tokens, logout } = useAuthStore.getState();
    if (!tokens?.refreshToken) {
      logout();
      return null;
    }
    try {
      const data = await authApi.refresh(tokens.refreshToken);
      useAuthStore.getState().setTokens({
        accessToken: data.accessToken,
        refreshToken: tokens.refreshToken,
      });
      setAccessToken(data.accessToken);
      return data.accessToken;
    } catch {
      logout();
      return null;
    }
  }

  getAccessToken(): string | null {
    return useAuthStore.getState().tokens?.accessToken ?? null;
  }

  /** Check if the server requires authentication (dev vs production). */
  async isAuthRequired(): Promise<boolean> {
    try {
      const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const res = await fetch(`${API_BASE}/api/auth/config`);
      const data = await res.json();
      return data.authRequired === true;
    } catch {
      return false; // If server is unreachable, don't block
    }
  }

  logout(): void {
    useAuthStore.getState().logout();
    setAccessToken(null);
    setRefreshTokenCallback(null);
    clearAuthCookie();
  }
}

export const authClient = new AuthClient();

/**
 * Fetch wrapper that auto-injects auth headers and handles token refresh.
 * Falls back to unauthenticated requests when the server is in dev mode.
 */
export async function authFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const { tokens, logout } = useAuthStore.getState();
  const headers = new Headers(init?.headers);

  if (tokens?.accessToken) {
    headers.set('Authorization', `Bearer ${tokens.accessToken}`);
  }

  let res = await fetch(input, { ...init, headers });

  if (res.status === 401 && tokens?.refreshToken) {
    const newToken = await authClient.refreshToken();
    if (newToken) {
      headers.set('Authorization', `Bearer ${newToken}`);
      res = await fetch(input, { ...init, headers });
    } else {
      logout();
    }
  }

  return res;
}
