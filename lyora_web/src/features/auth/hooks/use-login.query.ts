import { useMutation, useQueryClient, type UseMutationOptions } from '@tanstack/react-query';
import { authService } from '../services/auth.service';
import type { LoginCredentials, AuthSession } from '../types/auth.types';
import { authKeys } from './auth.keys';

export type UseLoginMutationOptions = Omit<
  UseMutationOptions<AuthSession, unknown, LoginCredentials>,
  'mutationFn'
> & {
  getRememberMe?: () => boolean;
};

export function useLoginMutation(options?: UseLoginMutationOptions) {
  const queryClient = useQueryClient();
  const { getRememberMe, ...mutationOptions } = options ?? {};

  return useMutation({
    ...mutationOptions,
    mutationFn: async (credentials: LoginCredentials) => {
      return authService.login(credentials, {
        rememberMe: getRememberMe ? getRememberMe() : true,
      });
    },
    onSuccess: (...args) => {
      queryClient.clear();
      queryClient.invalidateQueries({ queryKey: authKeys.session() });
      mutationOptions.onSuccess?.(...args);
    },
  });
}
