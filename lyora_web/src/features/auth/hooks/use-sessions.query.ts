import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationOptions,
  type UseQueryOptions,
} from '@tanstack/react-query';
import { authService } from '../services/auth.service';
import type { RevokeOtherSessionsResponse, UserSessionItem } from '../types/auth.types';
import { authKeys } from './auth.keys';

export type UseUserSessionsQueryOptions = Omit<
  UseQueryOptions<UserSessionItem[], unknown, UserSessionItem[], ReturnType<typeof authKeys.sessions>>,
  'queryKey' | 'queryFn'
>;

export function useUserSessionsQuery(
  enabled: boolean = true,
  options?: Omit<UseUserSessionsQueryOptions, 'enabled'>,
) {
  return useQuery({
    queryKey: authKeys.sessions(),
    queryFn: () => authService.getSessions(),
    enabled,
    staleTime: 30_000,
    refetchOnMount: 'always',
    ...options,
  });
}

export type UseRevokeSessionMutationOptions = Omit<
  UseMutationOptions<void, unknown, string>,
  'mutationFn'
>;

export function useRevokeSessionMutation(options?: UseRevokeSessionMutationOptions) {
  const queryClient = useQueryClient();

  return useMutation({
    ...options,
    mutationFn: (sessionId: string) => authService.revokeSession(sessionId),
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({ queryKey: authKeys.sessions() });
      options?.onSuccess?.(...args);
    },
  });
}

export type UseRevokeOtherSessionsMutationOptions = Omit<
  UseMutationOptions<RevokeOtherSessionsResponse, unknown, void>,
  'mutationFn'
>;

export function useRevokeOtherSessionsMutation(
  options?: UseRevokeOtherSessionsMutationOptions,
) {
  const queryClient = useQueryClient();

  return useMutation({
    ...options,
    mutationFn: () => authService.revokeOtherSessions(),
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({ queryKey: authKeys.sessions() });
      options?.onSuccess?.(...args);
    },
  });
}
