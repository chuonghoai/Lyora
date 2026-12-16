import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { conversationKeys } from '@/features/conversations/hooks/conversation.keys';
import { friendsKeys } from '@/features/friends/hooks/friends.keys';
import { postKeys } from '@/features/posts/hooks/post.keys';
import { userKeys } from '@/features/user/hooks/user.keys';
import { blockService } from '../services/block.service';
import type { BlockedUsersQueryParams } from '../types/block.types';
import { blockKeys } from './block.keys';

export function invalidateQueriesOnBlockChange(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: blockKeys.all });
  void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
  void queryClient.invalidateQueries({ queryKey: postKeys.details() });
  void queryClient.invalidateQueries({ queryKey: conversationKeys.all });
  void queryClient.invalidateQueries({ queryKey: friendsKeys.all });
  void queryClient.invalidateQueries({ queryKey: userKeys.all });
}

export function useBlockedUsersQuery(
  params: BlockedUsersQueryParams = {},
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: blockKeys.list(params),
    queryFn: () => blockService.getBlockedUsers(params),
    enabled: options?.enabled ?? true,
    staleTime: 30_000,
  });
}

export function useBlockStatusQuery(
  userId?: string | null,
  options?: { enabled?: boolean },
) {
  const normalizedId = userId?.trim() ?? '';
  return useQuery({
    queryKey: blockKeys.status(normalizedId),
    queryFn: () => blockService.getBlockStatus(normalizedId),
    enabled: Boolean(normalizedId) && (options?.enabled ?? true),
    staleTime: 30_000,
  });
}

export function useBlockUserMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => blockService.blockUser(userId),
    onSuccess: () => {
      invalidateQueriesOnBlockChange(queryClient);
    },
  });
}

export function useUnblockUserMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => blockService.unblockUser(userId),
    onSuccess: () => {
      invalidateQueriesOnBlockChange(queryClient);
    },
  });
}
