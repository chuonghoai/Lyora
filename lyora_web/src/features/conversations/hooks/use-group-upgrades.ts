import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { conversationService } from '../services/conversation.service';
import type { ConversationDetail } from '../types/conversation.types';
import { conversationKeys } from './conversation.keys';

export function useInfiniteGroupMembersQuery(
  conversationId: string | null | undefined,
  search = '',
  options?: { enabled?: boolean; limit?: number },
) {
  const limit = options?.limit ?? 20;
  return useInfiniteQuery({
    queryKey: conversationKeys.members(conversationId ?? '', search),
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      conversationService.getGroupMembers(conversationId as string, {
        page: pageParam,
        limit,
        ...(search.trim() ? { search: search.trim() } : {}),
      }),
    getNextPageParam: (lastPage) =>
      lastPage.meta?.hasNextPage ? lastPage.meta.page + 1 : undefined,
    enabled: Boolean(conversationId) && (options?.enabled ?? true),
    staleTime: 30_000,
  });
}

export function useUpdateAiSummarySettingMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      conversationId,
      enabled,
    }: {
      conversationId: string;
      enabled: boolean;
    }) => conversationService.updateAiSummarySetting(conversationId, enabled),
    onSuccess: (updated: ConversationDetail) => {
      queryClient.setQueryData(conversationKeys.detail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: conversationKeys.lists() });
    },
  });
}

export function useRespondAiSummaryRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      conversationId,
      accept,
    }: {
      conversationId: string;
      accept: boolean;
    }) => conversationService.respondAiSummaryRequest(conversationId, accept),
    onSuccess: (updated: ConversationDetail) => {
      queryClient.setQueryData(conversationKeys.detail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: conversationKeys.lists() });
    },
  });
}

export function useCancelAiSummaryRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (conversationId: string) =>
      conversationService.cancelAiSummaryRequest(conversationId),
    onSuccess: (updated: ConversationDetail) => {
      queryClient.setQueryData(conversationKeys.detail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: conversationKeys.lists() });
    },
  });
}

export function useUpdateGroupSettingsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      conversationId,
      requireJoinApproval,
    }: {
      conversationId: string;
      requireJoinApproval: boolean;
    }) =>
      conversationService.updateGroupSettings(
        conversationId,
        requireJoinApproval,
      ),
    onSuccess: (updated: ConversationDetail) => {
      queryClient.setQueryData(conversationKeys.detail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: conversationKeys.lists() });
    },
  });
}

export function useGroupBansQuery(
  conversationId: string | null | undefined,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: conversationKeys.bans(conversationId ?? ''),
    queryFn: () => conversationService.getGroupBans(conversationId as string),
    enabled: Boolean(conversationId) && (options?.enabled ?? true),
    staleTime: 15_000,
  });
}

export function useBanGroupMemberMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      conversationId,
      userId,
      reason,
    }: {
      conversationId: string;
      userId: string;
      reason?: string;
    }) => conversationService.banGroupMember(conversationId, userId, reason),
    onSuccess: (updated: ConversationDetail) => {
      queryClient.setQueryData(conversationKeys.detail(updated.id), updated);
      void queryClient.invalidateQueries({
        queryKey: conversationKeys.bans(updated.id),
      });
      void queryClient.invalidateQueries({
        queryKey: conversationKeys.membersPrefix(updated.id),
      });
      void queryClient.invalidateQueries({ queryKey: conversationKeys.lists() });
    },
  });
}

export function useUnbanGroupMemberMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      conversationId,
      userId,
    }: {
      conversationId: string;
      userId: string;
    }) => conversationService.unbanGroupMember(conversationId, userId),
    onSuccess: (_, vars) => {
      void queryClient.invalidateQueries({
        queryKey: conversationKeys.bans(vars.conversationId),
      });
    },
  });
}

export function useConversationJoinRequestsQuery(
  conversationId: string | null | undefined,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: conversationKeys.joinRequests(conversationId ?? ''),
    queryFn: () => conversationService.getJoinRequests(conversationId as string),
    enabled: Boolean(conversationId) && (options?.enabled ?? true),
    staleTime: 15_000,
  });
}

export function useApproveJoinRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      conversationId,
      requestId,
    }: {
      conversationId: string;
      requestId: string;
    }) => conversationService.approveJoinRequest(conversationId, requestId),
    onSuccess: (_, vars) => {
      void queryClient.invalidateQueries({
        queryKey: conversationKeys.joinRequests(vars.conversationId),
      });
      void queryClient.invalidateQueries({
        queryKey: conversationKeys.detail(vars.conversationId),
      });
      void queryClient.invalidateQueries({
        queryKey: conversationKeys.membersPrefix(vars.conversationId),
      });
      void queryClient.invalidateQueries({ queryKey: conversationKeys.lists() });
    },
  });
}

export function useRejectJoinRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      conversationId,
      requestId,
    }: {
      conversationId: string;
      requestId: string;
    }) => conversationService.rejectJoinRequest(conversationId, requestId),
    onSuccess: (_, vars) => {
      void queryClient.invalidateQueries({
        queryKey: conversationKeys.joinRequests(vars.conversationId),
      });
      void queryClient.invalidateQueries({
        queryKey: conversationKeys.detail(vars.conversationId),
      });
      void queryClient.invalidateQueries({ queryKey: conversationKeys.lists() });
    },
  });
}

export function usePendingBlockedGroupInvitationsQuery(options?: {
  enabled?: boolean;
}) {
  return useQuery({
    queryKey: conversationKeys.pendingBlockedInvitations(),
    queryFn: () => conversationService.getPendingBlockedInvitations(),
    enabled: options?.enabled ?? true,
    staleTime: 30_000,
  });
}

export function useRespondBlockedInvitationConsentMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      requestId,
      accept,
    }: {
      requestId: string;
      accept: boolean;
    }) => conversationService.respondBlockedInvitationConsent(requestId, accept),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: conversationKeys.pendingBlockedInvitations(),
      });
      void queryClient.invalidateQueries({ queryKey: conversationKeys.all });
    },
  });
}
