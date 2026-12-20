import { useMutation, useQueryClient, type UseMutationOptions } from '@tanstack/react-query';
import { authService } from '../services/auth.service';
import type { ChangePasswordPayload, ChangePasswordResponse } from '../types/auth.types';
import { authKeys } from './auth.keys';

export type UseChangePasswordMutationOptions = Omit<
  UseMutationOptions<ChangePasswordResponse, unknown, ChangePasswordPayload>,
  'mutationFn'
>;

export function useChangePasswordMutation(options?: UseChangePasswordMutationOptions) {
  const queryClient = useQueryClient();

  return useMutation({
    ...options,
    mutationFn: async (payload: ChangePasswordPayload) => {
      return authService.changePassword(payload);
    },
    onSuccess: (...args) => {
      const [, variables] = args;
      if (variables.revokeOtherSessions) {
        void queryClient.invalidateQueries({ queryKey: authKeys.sessions() });
      }
      options?.onSuccess?.(...args);
    },
  });
}
