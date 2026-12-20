import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { postKeys } from '@/features/posts/hooks/post.keys';
import { groupService } from '../services/group.service';
import type {
  AdminGroupPostsQueryParams,
  AdminGroupsQueryParams,
  AdminUpdateGroupSettingsPayload,
  GroupMembersQueryParams,
} from '../types/group.types';
import { groupKeys } from './group.keys';

export function useAdminGroupStatisticsQuery() {
  return useQuery({
    queryKey: groupKeys.adminStatistics(),
    queryFn: () => groupService.getAdminGroupStatistics(),
    staleTime: 60 * 1000,
  });
}

export function useAdminGroupsQuery(params: AdminGroupsQueryParams = {}) {
  const normalized: AdminGroupsQueryParams = {
    page: params.page ?? 1,
    limit: params.limit ?? 10,
    search: params.search?.trim() || undefined,
    privacy: params.privacy,
    joinPolicy: params.joinPolicy,
    status: params.status ?? 'ALL',
    requirePostApproval: params.requirePostApproval,
  };

  return useQuery({
    queryKey: groupKeys.adminList(normalized),
    queryFn: () => groupService.getAdminGroups(normalized),
    staleTime: 60 * 1000,
  });
}

export function useAdminGroupDetailQuery(groupId: string | null) {
  return useQuery({
    queryKey: groupKeys.adminDetail(groupId ?? ''),
    queryFn: () => groupService.getAdminGroupDetail(groupId!),
    enabled: Boolean(groupId),
    staleTime: 30 * 1000,
  });
}

export function useAdminGroupMembersQuery(
  groupId: string | null,
  params: GroupMembersQueryParams = {},
  options?: { enabled?: boolean },
) {
  const normalized: GroupMembersQueryParams = {
    page: params.page ?? 1,
    limit: params.limit ?? 10,
    search: params.search?.trim() || undefined,
    role: params.role,
  };

  return useQuery({
    queryKey: groupKeys.adminMembers(groupId ?? '', normalized),
    queryFn: () => groupService.getAdminGroupMembers(groupId!, normalized),
    enabled: Boolean(groupId) && (options?.enabled ?? true),
    staleTime: 30 * 1000,
  });
}

export function useAdminGroupPostsQuery(
  groupId: string | null,
  params: AdminGroupPostsQueryParams = {},
  options?: { enabled?: boolean },
) {
  const normalized: AdminGroupPostsQueryParams = {
    page: params.page ?? 1,
    limit: params.limit ?? 10,
    search: params.search?.trim() || undefined,
    filter: params.filter && params.filter !== 'ALL' ? params.filter : undefined,
  };

  return useQuery({
    queryKey: groupKeys.adminPosts(groupId ?? '', normalized),
    queryFn: () => groupService.getAdminGroupPosts(groupId!, normalized),
    enabled: Boolean(groupId) && (options?.enabled ?? true),
    staleTime: 30 * 1000,
  });
}

export function useLockAdminGroupMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ groupId, reason }: { groupId: string; reason: string }) =>
      groupService.lockAdminGroup(groupId, reason),
    onSuccess: (updated) => {
      queryClient.setQueryData(groupKeys.adminDetail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: groupKeys.adminAll() });
      void queryClient.invalidateQueries({ queryKey: groupKeys.detail(updated.id) });
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists() });
    },
  });
}

export function useUnlockAdminGroupMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (groupId: string) => groupService.unlockAdminGroup(groupId),
    onSuccess: (updated) => {
      queryClient.setQueryData(groupKeys.adminDetail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: groupKeys.adminAll() });
      void queryClient.invalidateQueries({ queryKey: groupKeys.detail(updated.id) });
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists() });
    },
  });
}

export function useUpdateAdminGroupSettingsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      groupId,
      payload,
    }: {
      groupId: string;
      payload: AdminUpdateGroupSettingsPayload;
    }) => groupService.updateAdminGroupSettings(groupId, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(groupKeys.adminDetail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: groupKeys.adminAll() });
      void queryClient.invalidateQueries({ queryKey: groupKeys.detail(updated.id) });
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists() });
    },
  });
}

export function useRemoveAdminGroupMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ groupId, reason }: { groupId: string; reason: string }) =>
      groupService.removeAdminGroup(groupId, reason),
    onSuccess: (_data, { groupId }) => {
      queryClient.removeQueries({ queryKey: groupKeys.adminDetail(groupId) });
      queryClient.removeQueries({ queryKey: groupKeys.detail(groupId) });
      void queryClient.invalidateQueries({ queryKey: groupKeys.adminAll() });
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: postKeys.lists() });
    },
  });
}

export function useFlagAdminGroupViolationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ groupId, reason }: { groupId: string; reason: string }) =>
      groupService.flagAdminGroupViolation(groupId, reason),
    onSuccess: (updated) => {
      queryClient.setQueryData(groupKeys.adminDetail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: groupKeys.adminAll() });
      void queryClient.invalidateQueries({ queryKey: groupKeys.detail(updated.id) });
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists() });
    },
  });
}

export function useClearAdminGroupViolationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (groupId: string) => groupService.clearAdminGroupViolation(groupId),
    onSuccess: (updated) => {
      queryClient.setQueryData(groupKeys.adminDetail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: groupKeys.adminAll() });
      void queryClient.invalidateQueries({ queryKey: groupKeys.detail(updated.id) });
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists() });
    },
  });
}

export function useFlagAdminGroupAvatarViolationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ groupId, reason }: { groupId: string; reason: string }) =>
      groupService.flagAdminGroupAvatarViolation(groupId, reason),
    onSuccess: (updated) => {
      queryClient.setQueryData(groupKeys.adminDetail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: groupKeys.adminAll() });
      void queryClient.invalidateQueries({ queryKey: groupKeys.detail(updated.id) });
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists() });
    },
  });
}

export function useClearAdminGroupAvatarViolationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (groupId: string) =>
      groupService.clearAdminGroupAvatarViolation(groupId),
    onSuccess: (updated) => {
      queryClient.setQueryData(groupKeys.adminDetail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: groupKeys.adminAll() });
      void queryClient.invalidateQueries({ queryKey: groupKeys.detail(updated.id) });
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists() });
    },
  });
}

export function useFlagAdminGroupCoverViolationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ groupId, reason }: { groupId: string; reason: string }) =>
      groupService.flagAdminGroupCoverViolation(groupId, reason),
    onSuccess: (updated) => {
      queryClient.setQueryData(groupKeys.adminDetail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: groupKeys.adminAll() });
      void queryClient.invalidateQueries({ queryKey: groupKeys.detail(updated.id) });
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists() });
    },
  });
}

export function useClearAdminGroupCoverViolationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (groupId: string) =>
      groupService.clearAdminGroupCoverViolation(groupId),
    onSuccess: (updated) => {
      queryClient.setQueryData(groupKeys.adminDetail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: groupKeys.adminAll() });
      void queryClient.invalidateQueries({ queryKey: groupKeys.detail(updated.id) });
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists() });
    },
  });
}
