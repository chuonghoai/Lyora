import { useCallback } from 'react';
import { useMutation, useQueryClient, type UseMutationOptions } from '@tanstack/react-query';
import { authService } from '../services/auth.service';

export type UseLogoutMutationOptions = Omit<
  UseMutationOptions<void, unknown, void>,
  'mutationFn'
>;

export function useLogoutMutation(options?: UseLogoutMutationOptions) {
  const queryClient = useQueryClient();

  const logoutOptimistic = useCallback(() => {
    authService.logoutOptimistic({ queryClient });
  }, [queryClient]);

  const mutation = useMutation({
    ...options,
    mutationFn: async () => {
      logoutOptimistic();
    },
    onSettled: (...args) => {
      queryClient.clear();
      options?.onSettled?.(...args);
    },
    onSuccess: (...args) => {
      options?.onSuccess?.(...args);
    },
  });

  return {
    ...mutation,
    logoutOptimistic,
  };
}
