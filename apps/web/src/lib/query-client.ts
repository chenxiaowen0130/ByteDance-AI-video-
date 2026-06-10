/**
 * TanStack Query client configuration.
 *
 * Provides stale-while-revalidate caching for all API data.
 * Components import query hooks instead of calling api.ts directly.
 */

import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60,       // 1 min before data is considered stale
      gcTime: 1000 * 60 * 10,     // 10 min garbage collection (formerly cacheTime)
      retry: 2,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: 1,
    },
  },
});
