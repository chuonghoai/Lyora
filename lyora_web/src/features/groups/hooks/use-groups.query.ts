import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { postKeys } from '@/features/posts/hooks/post.keys';
import { groupService } from '../services/group.service';
import type {
  CreateGroupPayload,
  GroupMemberRole,
  GroupMembersQueryParams,
  GroupMyPostsQueryParams,
  GroupsQueryParams,
  JoinGroupPayload,
  UpdateGroupPayload,
} from '../types/group.types';
import { groupKeys } from './group.keys';

export function useGroupsQuery(
  params: GroupsQueryParams = {},
  options?: { enabled?: boolean },
) {
  const normalized: GroupsQueryParams = {
    page: params.page ?? 1,
    limit: params.limit ?? 12,
    scope: params.scope ?? 'discover',
    search: params.search?.trim() || undefined,
    privacy: params.privacy,
    sortBy: params.sortBy,
  };

  return useQuery({
    queryKey: groupKeys.list(normalized),
    queryFn: () => groupService.getGroups(normalized),
    enabled: options?.enabled ?? true,
    staleTime: 60 * 1000,
  });
}

export function useGroupDetailQuery(
  groupId: string | undefined,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: groupKeys.detail(groupId ?? ''),
    queryFn: () => groupService.getGroupDetail(groupId!),
    enabled: Boolean(groupId) && (options?.enabled ?? true),
    staleTime: 60 * 1000,
  });
}

export function useGroupMembersQuery(
  groupId: string | undefined,
  params: GroupMembersQueryParams = {},
  options?: { enabled?: boolean },
) {
  const normalized: GroupMembersQueryParams = {
    page: params.page ?? 1,
    limit: params.limit ?? 20,
    search: params.search?.trim() || undefined,
    role: params.role,
  };

  return useQuery({
    queryKey: groupKeys.members(groupId ?? '', normalized),
    queryFn: () => groupService.getMembers(groupId!, normalized),
    enabled: Boolean(groupId) && (options?.enabled ?? true),
    staleTime: 60 * 1000,
  });
}

export function useGroupJoinRequestsQuery(
  groupId: string | undefined,
  params: GroupMembersQueryParams = {},
  options?: { enabled?: boolean },
) {
  const normalized: GroupMembersQueryParams = {
    page: params.page ?? 1,
    limit: params.limit ?? 20,
    search: params.search?.trim() || undefined,
  };

  return useQuery({
    queryKey: groupKeys.joinRequests(groupId ?? '', normalized),
    queryFn: () => groupService.getJoinRequests(groupId!, normalized),
    enabled: Boolean(groupId) && (options?.enabled ?? true),
    staleTime: 30 * 1000,
  });
}

export function useGroupPendingPostsQuery(
  groupId: string | undefined,
  params: GroupMembersQueryParams = {},
  options?: { enabled?: boolean },
) {
  const normalized: GroupMembersQueryParams = {
    page: params.page ?? 1,
    limit: params.limit ?? 10,
  };

  return useQuery({
    queryKey: groupKeys.pendingPosts(groupId ?? '', normalized),
    queryFn: () => groupService.getPendingPosts(groupId!, normalized),
    enabled: Boolean(groupId) && (options?.enabled ?? true),
    staleTime: 30 * 1000,
  });
}

export function useGroupMyPostsQuery(
  groupId: string | undefined,
  params: GroupMyPostsQueryParams = {},
  options?: { enabled?: boolean },
) {
  const normalized: GroupMyPostsQueryParams = {
    page: params.page ?? 1,
    limit: params.limit ?? 10,
    status: params.status ?? 'published',
  };

  return useQuery({
    queryKey: groupKeys.myPosts(groupId ?? '', normalized),
    queryFn: () => groupService.getMyPosts(groupId!, normalized),
    enabled: Boolean(groupId) && (options?.enabled ?? true),
    staleTime: 30 * 1000,
  });
}

export function useUploadGroupImageMutation() {
  return useMutation({
    mutationFn: (file: File) => groupService.uploadGroupImage(file),
  });
}

export function useCreateGroupMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateGroupPayload) => groupService.createGroup(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: groupKeys.all });
    },
  });
}

export function useUpdateGroupMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      groupId,
      payload,
    }: {
      groupId: string;
      payload: UpdateGroupPayload;
    }) => groupService.updateGroup(groupId, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(groupKeys.detail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: groupKeys.adminAll() });
      void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
    },
  });
}

export function useDeleteGroupMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (groupId: string) => groupService.deleteGroup(groupId),
    onSuccess: (_data, groupId) => {
      queryClient.removeQueries({ queryKey: groupKeys.detail(groupId) });
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: groupKeys.adminAll() });
      void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
    },
  });
}

export function useJoinGroupMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      groupId,
      payload,
    }: {
      groupId: string;
      payload?: JoinGroupPayload;
    }) => groupService.joinGroup(groupId, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(groupKeys.detail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
    },
  });
}

export function useCancelGroupJoinRequestMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (groupId: string) => groupService.cancelJoinRequest(groupId),
    onSuccess: (_data, groupId) => {
      void queryClient.invalidateQueries({ queryKey: groupKeys.detail(groupId) });
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists() });
    },
  });
}

export function useLeaveCommunityGroupMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (groupId: string) => groupService.leaveGroup(groupId),
    onSuccess: (_data, groupId) => {
      void queryClient.invalidateQueries({ queryKey: groupKeys.detail(groupId) });
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
    },
  });
}

export function useApproveGroupJoinRequestMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ groupId, memberId }: { groupId: string; memberId: string }) =>
      groupService.approveJoinRequest(groupId, memberId),
    onSuccess: (_data, { groupId }) => {
      void queryClient.invalidateQueries({ queryKey: groupKeys.detail(groupId) });
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: groupKeys.adminAll() });
    },
  });
}

export function useRejectGroupJoinRequestMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      groupId,
      memberId,
      reason,
    }: {
      groupId: string;
      memberId: string;
      reason?: string;
    }) => groupService.rejectJoinRequest(groupId, memberId, reason),
    onSuccess: (_data, { groupId }) => {
      void queryClient.invalidateQueries({ queryKey: groupKeys.detail(groupId) });
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: groupKeys.adminAll() });
    },
  });
}

export function useApproveAllGroupJoinRequestsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (groupId: string) => groupService.approveAllJoinRequests(groupId),
    onSuccess: (_data, groupId) => {
      void queryClient.invalidateQueries({ queryKey: groupKeys.detail(groupId) });
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: groupKeys.adminAll() });
    },
  });
}

export function useRejectAllGroupJoinRequestsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ groupId, reason }: { groupId: string; reason?: string }) =>
      groupService.rejectAllJoinRequests(groupId, reason),
    onSuccess: (_data, { groupId }) => {
      void queryClient.invalidateQueries({ queryKey: groupKeys.detail(groupId) });
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: groupKeys.adminAll() });
    },
  });
}

export function useUpdateGroupMemberRoleMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      groupId,
      userId,
      role,
    }: {
      groupId: string;
      userId: string;
      role: GroupMemberRole;
    }) => groupService.updateMemberRole(groupId, userId, role),
    onSuccess: (_data, { groupId }) => {
      void queryClient.invalidateQueries({ queryKey: groupKeys.detail(groupId) });
      void queryClient.invalidateQueries({ queryKey: groupKeys.adminAll() });
      void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
    },
  });
}

export function useRemoveCommunityGroupMemberMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ groupId, userId }: { groupId: string; userId: string }) =>
      groupService.removeMember(groupId, userId),
    onSuccess: (_data, { groupId }) => {
      void queryClient.invalidateQueries({ queryKey: groupKeys.detail(groupId) });
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: groupKeys.adminAll() });
    },
  });
}

export function useInviteGroupFriendsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ groupId, userIds }: { groupId: string; userIds: string[] }) =>
      groupService.inviteFriends(groupId, userIds),
    onSuccess: (_data, { groupId }) => {
      void queryClient.invalidateQueries({ queryKey: groupKeys.detail(groupId) });
    },
  });
}

export function useRespondGroupInvitationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      groupId,
      action,
    }: {
      groupId: string;
      action: 'ACCEPT' | 'DECLINE';
    }) => groupService.respondInvitation(groupId, action),
    onSuccess: (_data, { groupId }) => {
      void queryClient.invalidateQueries({ queryKey: groupKeys.detail(groupId) });
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
    },
  });
}

export function useApproveGroupPostMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ groupId, postId }: { groupId: string; postId: string }) =>
      groupService.approvePost(groupId, postId),
    onSuccess: (_data, { groupId }) => {
      void queryClient.invalidateQueries({ queryKey: groupKeys.detail(groupId) });
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: groupKeys.adminAll() });
      void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: postKeys.details() });
    },
  });
}

export function useRejectGroupPostMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      groupId,
      postId,
      reason,
    }: {
      groupId: string;
      postId: string;
      reason: string;
    }) => groupService.rejectPost(groupId, postId, reason),
    onSuccess: (_data, { groupId }) => {
      void queryClient.invalidateQueries({ queryKey: groupKeys.detail(groupId) });
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: groupKeys.adminAll() });
      void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: postKeys.details() });
    },
  });
}

export function useApproveAllGroupPostsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (groupId: string) => groupService.approveAllPendingPosts(groupId),
    onSuccess: (_data, groupId) => {
      void queryClient.invalidateQueries({ queryKey: groupKeys.detail(groupId) });
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: groupKeys.adminAll() });
      void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: postKeys.details() });
    },
  });
}

export function useRejectAllGroupPostsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ groupId, reason }: { groupId: string; reason: string }) =>
      groupService.rejectAllPendingPosts(groupId, reason),
    onSuccess: (_data, { groupId }) => {
      void queryClient.invalidateQueries({ queryKey: groupKeys.detail(groupId) });
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: groupKeys.adminAll() });
      void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: postKeys.details() });
    },
  });
}

export function usePinGroupPostMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      groupId,
      postId,
      pinned,
    }: {
      groupId: string;
      postId: string;
      pinned: boolean;
    }) =>
      pinned
        ? groupService.unpinPost(groupId, postId)
        : groupService.pinPost(groupId, postId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: groupKeys.adminAll() });
      void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
    },
  });
}
