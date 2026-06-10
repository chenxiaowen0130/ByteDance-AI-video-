/**
 * React Query hooks for scripts.
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { scriptsApi } from '@/lib/api';

export function useScript(scriptId: string | null) {
  return useQuery({
    queryKey: ['scripts', scriptId],
    queryFn: () => scriptsApi.get(scriptId!),
    enabled: !!scriptId,
  });
}

export function useScriptsByProject(projectId: string) {
  return useQuery({
    queryKey: ['scripts', 'by-project', projectId],
    queryFn: () => scriptsApi.list(projectId),
    enabled: !!projectId,
  });
}

export function useGenerateScript() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: scriptsApi.generate,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['scripts'] });
    },
  });
}

export function useRegenerateScript() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ scriptId }: { scriptId: string }) =>
      scriptsApi.regenerate(scriptId),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['scripts', variables.scriptId] });
    },
  });
}
