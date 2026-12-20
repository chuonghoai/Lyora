import type {
  AdminGroupPostsQueryParams,
  AdminGroupsQueryParams,
  GroupMembersQueryParams,
  GroupMyPostsQueryParams,
  GroupsQueryParams,
} from '../types/group.types';

export const groupKeys = {
  all: ['groups'] as const,
  lists: () => [...groupKeys.all, 'list'] as const,
  list: (params: GroupsQueryParams = {}) => [...groupKeys.lists(), params] as const,
  details: () => [...groupKeys.all, 'detail'] as const,
  detail: (groupId: string) => [...groupKeys.details(), groupId] as const,
  members: (groupId: string, params: GroupMembersQueryParams = {}) =>
    [...groupKeys.detail(groupId), 'members', params] as const,
  joinRequests: (groupId: string, params: GroupMembersQueryParams = {}) =>
    [...groupKeys.detail(groupId), 'join-requests', params] as const,
  pendingPosts: (groupId: string, params: GroupMembersQueryParams = {}) =>
    [...groupKeys.detail(groupId), 'pending-posts', params] as const,
  myPosts: (groupId: string, params: GroupMyPostsQueryParams = {}) =>
    [...groupKeys.detail(groupId), 'my-posts', params] as const,

  adminAll: () => [...groupKeys.all, 'admin'] as const,
  adminStatistics: () => [...groupKeys.adminAll(), 'statistics'] as const,
  adminList: (params: AdminGroupsQueryParams = {}) =>
    [...groupKeys.adminAll(), 'list', params] as const,
  adminDetail: (groupId: string) =>
    [...groupKeys.adminAll(), 'detail', groupId] as const,
  adminMembers: (groupId: string, params: GroupMembersQueryParams = {}) =>
    [...groupKeys.adminDetail(groupId), 'members', params] as const,
  adminPosts: (groupId: string, params: AdminGroupPostsQueryParams = {}) =>
    [...groupKeys.adminDetail(groupId), 'posts', params] as const,
};
