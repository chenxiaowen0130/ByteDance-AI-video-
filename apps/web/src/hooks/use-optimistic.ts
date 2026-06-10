/**
 * Generic optimistic update helper for TanStack Query mutations.
 *
 * Usage:
 *   const mutation = useOptimisticMutation({
 *     mutationFn: scriptsApi.generate,
 *     queryKey: ['scripts'],
 *     optimisticUpdate: (old, newInput) => [...old, { id: 'temp', ...newInput }],
 *   });
 */

import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';

interface OptimisticMutationOptions<TData, TVariables, TContext> {
  mutationFn: (variables: TVariables) => Promise<TData>;
  queryKey: QueryKey;
  /** Return the optimistically-updated cache value */
  optimisticUpdate?: (old: TData | undefined, variables: TVariables) => TData;
  onSuccess?: (data: TData, variables: TVariables) => void;
  onError?: (error: Error, variables: TVariables, context?: TContext) => void;
}

export function useOptimisticMutation<TData, TVariables, TContext = unknown>(
  opts: OptimisticMutationOptions<TData, TVariables, TContext>,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: opts.mutationFn,
    onMutate: async (variables) => {
      await queryClient.cancelQueries({ queryKey: opts.queryKey });
      const previous = queryClient.getQueryData<TData>(opts.queryKey);

      if (opts.optimisticUpdate) {
        const updated = opts.optimisticUpdate(previous, variables);
        queryClient.setQueryData(opts.queryKey, updated);
      }

      return { previous } as unknown as TContext;
    },
    onError: (err: Error, variables, context) => {
      if (context) {
        queryClient.setQueryData(opts.queryKey, (context as unknown as { previous: TData }).previous);
      }
      opts.onError?.(err, variables, context);
    },
    onSuccess: (data, variables) => {
      opts.onSuccess?.(data, variables);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: opts.queryKey });
    },
  });
}
