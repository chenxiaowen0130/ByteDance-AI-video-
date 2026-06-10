/**
 * React Query hooks for assets.
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { assetsApi } from '@/lib/api';

export function useAssets(projectId: string) {
  return useQuery({
    queryKey: ['assets', projectId],
    queryFn: () => assetsApi.list(projectId),
    enabled: !!projectId,
  });
}

export function useAssetSearch(projectId: string, query: string) {
  return useQuery({
    queryKey: ['assets', 'search', projectId, query],
    queryFn: () => assetsApi.search(projectId, query),
    enabled: !!query && query.length >= 2,
    staleTime: 0,
  });
}

export function useUploadAsset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ projectId, file }: { projectId: string; file: File }) =>
      assetsApi.upload(file, projectId),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['assets', variables.projectId] });
    },
  });
}

export function useRemoveAsset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, projectId: _projectId }: { id: string; projectId: string }) =>
      assetsApi.remove(id),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['assets', variables.projectId] });
    },
  });
}
