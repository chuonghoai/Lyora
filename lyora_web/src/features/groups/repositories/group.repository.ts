import { apiClient, CORE_CONSTANTS, type ApiResponse } from '@/core';
import type { Post } from '@/features/posts';
import type {
  AdminGroupDetail,
  AdminGroupItem,
  AdminGroupPostsQueryParams,
  AdminGroupStatistics,
  AdminGroupsQueryParams,
  AdminUpdateGroupSettingsPayload,
  CreateGroupPayload,
  GroupBulkActionResult,
  GroupDetail,
  GroupJoinRequestItem,
  GroupMemberItem,
  GroupMemberRole,
  GroupMembersQueryParams,
  GroupMyPostsQueryParams,
  GroupMyPostsResult,
  GroupSummary,
  GroupsQueryParams,
  JoinGroupPayload,
  UpdateGroupPayload,
} from '../types/group.types';

export interface IGroupRepository {
  uploadGroupImage(file: File): Promise<ApiResponse<{ url: string; publicId: string }>>;
  createGroup(payload: CreateGroupPayload): Promise<ApiResponse<GroupDetail>>;
  getGroups(params: GroupsQueryParams): Promise<ApiResponse<GroupSummary[]>>;
  getGroupDetail(groupId: string): Promise<ApiResponse<GroupDetail>>;
  updateGroup(
    groupId: string,
    payload: UpdateGroupPayload,
  ): Promise<ApiResponse<GroupDetail>>;
  deleteGroup(groupId: string): Promise<ApiResponse<null>>;
  joinGroup(groupId: string, payload?: JoinGroupPayload): Promise<ApiResponse<GroupDetail>>;
  cancelJoinRequest(groupId: string): Promise<ApiResponse<null>>;
  leaveGroup(groupId: string): Promise<ApiResponse<null>>;
  getMembers(
    groupId: string,
    params: GroupMembersQueryParams,
  ): Promise<ApiResponse<GroupMemberItem[]>>;
  getJoinRequests(
    groupId: string,
    params: GroupMembersQueryParams,
  ): Promise<ApiResponse<GroupJoinRequestItem[]>>;
  approveJoinRequest(
    groupId: string,
    memberId: string,
  ): Promise<ApiResponse<GroupMemberItem>>;
  rejectJoinRequest(
    groupId: string,
    memberId: string,
    reason?: string,
  ): Promise<ApiResponse<null>>;
  approveAllJoinRequests(groupId: string): Promise<ApiResponse<GroupBulkActionResult>>;
  rejectAllJoinRequests(
    groupId: string,
    reason?: string,
  ): Promise<ApiResponse<GroupBulkActionResult>>;
  updateMemberRole(
    groupId: string,
    userId: string,
    role: GroupMemberRole,
  ): Promise<ApiResponse<GroupMemberItem>>;
  removeMember(groupId: string, userId: string): Promise<ApiResponse<null>>;
  inviteFriends(
    groupId: string,
    userIds: string[],
  ): Promise<ApiResponse<{ invitedCount: number }>>;
  respondInvitation(
    groupId: string,
    action: 'ACCEPT' | 'DECLINE',
  ): Promise<ApiResponse<GroupDetail | null>>;
  getPendingPosts(
    groupId: string,
    params: GroupMembersQueryParams,
  ): Promise<ApiResponse<Post[]>>;
  approveAllPendingPosts(groupId: string): Promise<ApiResponse<GroupBulkActionResult>>;
  rejectAllPendingPosts(
    groupId: string,
    reason: string,
  ): Promise<ApiResponse<GroupBulkActionResult>>;
  getMyPosts(
    groupId: string,
    params: GroupMyPostsQueryParams,
  ): Promise<ApiResponse<GroupMyPostsResult>>;
  approvePost(groupId: string, postId: string): Promise<ApiResponse<Post>>;
  rejectPost(groupId: string, postId: string, reason: string): Promise<ApiResponse<null>>;
  pinPost(groupId: string, postId: string): Promise<ApiResponse<Post>>;
  unpinPost(groupId: string, postId: string): Promise<ApiResponse<Post>>;

  getAdminGroupStatistics(): Promise<ApiResponse<AdminGroupStatistics>>;
  getAdminGroups(params: AdminGroupsQueryParams): Promise<ApiResponse<AdminGroupItem[]>>;
  getAdminGroupDetail(groupId: string): Promise<ApiResponse<AdminGroupDetail>>;
  getAdminGroupMembers(
    groupId: string,
    params: GroupMembersQueryParams,
  ): Promise<ApiResponse<GroupMemberItem[]>>;
  getAdminGroupPosts(
    groupId: string,
    params: AdminGroupPostsQueryParams,
  ): Promise<ApiResponse<Post[]>>;
  lockAdminGroup(groupId: string, reason: string): Promise<ApiResponse<AdminGroupDetail>>;
  unlockAdminGroup(groupId: string): Promise<ApiResponse<AdminGroupDetail>>;
  flagAdminGroupViolation(
    groupId: string,
    reason: string,
  ): Promise<ApiResponse<AdminGroupDetail>>;
  clearAdminGroupViolation(groupId: string): Promise<ApiResponse<AdminGroupDetail>>;
  flagAdminGroupAvatarViolation(
    groupId: string,
    reason: string,
  ): Promise<ApiResponse<AdminGroupDetail>>;
  clearAdminGroupAvatarViolation(
    groupId: string,
  ): Promise<ApiResponse<AdminGroupDetail>>;
  flagAdminGroupCoverViolation(
    groupId: string,
    reason: string,
  ): Promise<ApiResponse<AdminGroupDetail>>;
  clearAdminGroupCoverViolation(
    groupId: string,
  ): Promise<ApiResponse<AdminGroupDetail>>;
  updateAdminGroupSettings(
    groupId: string,
    payload: AdminUpdateGroupSettingsPayload,
  ): Promise<ApiResponse<AdminGroupDetail>>;
  removeAdminGroup(groupId: string, reason: string): Promise<ApiResponse<null>>;
}

export class GroupRepository implements IGroupRepository {
  async uploadGroupImage(
    file: File,
  ): Promise<ApiResponse<{ url: string; publicId: string }>> {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient.post<
      ApiResponse<{ url: string; publicId: string }>,
      ApiResponse<{ url: string; publicId: string }>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.GROUPS}/upload-image`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    });
  }

  async createGroup(payload: CreateGroupPayload): Promise<ApiResponse<GroupDetail>> {
    return apiClient.post<ApiResponse<GroupDetail>, ApiResponse<GroupDetail>>(
      CORE_CONSTANTS.API_ENDPOINTS.GROUPS,
      payload,
    );
  }

  async getGroups(params: GroupsQueryParams): Promise<ApiResponse<GroupSummary[]>> {
    return apiClient.get<ApiResponse<GroupSummary[]>, ApiResponse<GroupSummary[]>>(
      CORE_CONSTANTS.API_ENDPOINTS.GROUPS,
      { params },
    );
  }

  async getGroupDetail(groupId: string): Promise<ApiResponse<GroupDetail>> {
    return apiClient.get<ApiResponse<GroupDetail>, ApiResponse<GroupDetail>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.GROUPS}/${encodeURIComponent(groupId)}`,
    );
  }

  async updateGroup(
    groupId: string,
    payload: UpdateGroupPayload,
  ): Promise<ApiResponse<GroupDetail>> {
    return apiClient.patch<ApiResponse<GroupDetail>, ApiResponse<GroupDetail>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.GROUPS}/${encodeURIComponent(groupId)}`,
      payload,
    );
  }

  async deleteGroup(groupId: string): Promise<ApiResponse<null>> {
    return apiClient.delete<ApiResponse<null>, ApiResponse<null>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.GROUPS}/${encodeURIComponent(groupId)}`,
    );
  }

  async joinGroup(
    groupId: string,
    payload?: JoinGroupPayload,
  ): Promise<ApiResponse<GroupDetail>> {
    return apiClient.post<ApiResponse<GroupDetail>, ApiResponse<GroupDetail>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.GROUPS}/${encodeURIComponent(groupId)}/join`,
      payload ?? {},
    );
  }

  async cancelJoinRequest(groupId: string): Promise<ApiResponse<null>> {
    return apiClient.delete<ApiResponse<null>, ApiResponse<null>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.GROUPS}/${encodeURIComponent(groupId)}/join-request`,
    );
  }

  async leaveGroup(groupId: string): Promise<ApiResponse<null>> {
    return apiClient.post<ApiResponse<null>, ApiResponse<null>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.GROUPS}/${encodeURIComponent(groupId)}/leave`,
    );
  }

  async getMembers(
    groupId: string,
    params: GroupMembersQueryParams,
  ): Promise<ApiResponse<GroupMemberItem[]>> {
    return apiClient.get<ApiResponse<GroupMemberItem[]>, ApiResponse<GroupMemberItem[]>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.GROUPS}/${encodeURIComponent(groupId)}/members`,
      { params },
    );
  }

  async getJoinRequests(
    groupId: string,
    params: GroupMembersQueryParams,
  ): Promise<ApiResponse<GroupJoinRequestItem[]>> {
    return apiClient.get<
      ApiResponse<GroupJoinRequestItem[]>,
      ApiResponse<GroupJoinRequestItem[]>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.GROUPS}/${encodeURIComponent(groupId)}/join-requests`,
      { params },
    );
  }

  async approveJoinRequest(
    groupId: string,
    memberId: string,
  ): Promise<ApiResponse<GroupMemberItem>> {
    return apiClient.post<ApiResponse<GroupMemberItem>, ApiResponse<GroupMemberItem>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.GROUPS}/${encodeURIComponent(groupId)}/join-requests/${encodeURIComponent(memberId)}/approve`,
    );
  }

  async rejectJoinRequest(
    groupId: string,
    memberId: string,
    reason?: string,
  ): Promise<ApiResponse<null>> {
    return apiClient.post<ApiResponse<null>, ApiResponse<null>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.GROUPS}/${encodeURIComponent(groupId)}/join-requests/${encodeURIComponent(memberId)}/reject`,
      reason ? { reason } : {},
    );
  }

  async approveAllJoinRequests(
    groupId: string,
  ): Promise<ApiResponse<GroupBulkActionResult>> {
    return apiClient.post<
      ApiResponse<GroupBulkActionResult>,
      ApiResponse<GroupBulkActionResult>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.GROUPS}/${encodeURIComponent(groupId)}/join-requests/approve-all`,
    );
  }

  async rejectAllJoinRequests(
    groupId: string,
    reason?: string,
  ): Promise<ApiResponse<GroupBulkActionResult>> {
    return apiClient.post<
      ApiResponse<GroupBulkActionResult>,
      ApiResponse<GroupBulkActionResult>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.GROUPS}/${encodeURIComponent(groupId)}/join-requests/reject-all`,
      reason ? { reason } : {},
    );
  }

  async updateMemberRole(
    groupId: string,
    userId: string,
    role: GroupMemberRole,
  ): Promise<ApiResponse<GroupMemberItem>> {
    return apiClient.patch<ApiResponse<GroupMemberItem>, ApiResponse<GroupMemberItem>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.GROUPS}/${encodeURIComponent(groupId)}/members/${encodeURIComponent(userId)}/role`,
      { role },
    );
  }

  async removeMember(groupId: string, userId: string): Promise<ApiResponse<null>> {
    return apiClient.delete<ApiResponse<null>, ApiResponse<null>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.GROUPS}/${encodeURIComponent(groupId)}/members/${encodeURIComponent(userId)}`,
    );
  }

  async inviteFriends(
    groupId: string,
    userIds: string[],
  ): Promise<ApiResponse<{ invitedCount: number }>> {
    return apiClient.post<
      ApiResponse<{ invitedCount: number }>,
      ApiResponse<{ invitedCount: number }>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.GROUPS}/${encodeURIComponent(groupId)}/invitations`,
      { userIds },
    );
  }

  async respondInvitation(
    groupId: string,
    action: 'ACCEPT' | 'DECLINE',
  ): Promise<ApiResponse<GroupDetail | null>> {
    return apiClient.post<
      ApiResponse<GroupDetail | null>,
      ApiResponse<GroupDetail | null>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.GROUPS}/${encodeURIComponent(groupId)}/invitations/respond`,
      { action },
    );
  }

  async getPendingPosts(
    groupId: string,
    params: GroupMembersQueryParams,
  ): Promise<ApiResponse<Post[]>> {
    return apiClient.get<ApiResponse<Post[]>, ApiResponse<Post[]>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.GROUPS}/${encodeURIComponent(groupId)}/pending-posts`,
      { params },
    );
  }

  async approveAllPendingPosts(
    groupId: string,
  ): Promise<ApiResponse<GroupBulkActionResult>> {
    return apiClient.post<
      ApiResponse<GroupBulkActionResult>,
      ApiResponse<GroupBulkActionResult>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.GROUPS}/${encodeURIComponent(groupId)}/pending-posts/approve-all`,
    );
  }

  async rejectAllPendingPosts(
    groupId: string,
    reason: string,
  ): Promise<ApiResponse<GroupBulkActionResult>> {
    return apiClient.post<
      ApiResponse<GroupBulkActionResult>,
      ApiResponse<GroupBulkActionResult>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.GROUPS}/${encodeURIComponent(groupId)}/pending-posts/reject-all`,
      { reason },
    );
  }

  async getMyPosts(
    groupId: string,
    params: GroupMyPostsQueryParams,
  ): Promise<ApiResponse<GroupMyPostsResult>> {
    return apiClient.get<ApiResponse<GroupMyPostsResult>, ApiResponse<GroupMyPostsResult>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.GROUPS}/${encodeURIComponent(groupId)}/my-posts`,
      { params },
    );
  }

  async approvePost(groupId: string, postId: string): Promise<ApiResponse<Post>> {
    return apiClient.post<ApiResponse<Post>, ApiResponse<Post>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.GROUPS}/${encodeURIComponent(groupId)}/posts/${encodeURIComponent(postId)}/approve`,
    );
  }

  async rejectPost(
    groupId: string,
    postId: string,
    reason: string,
  ): Promise<ApiResponse<null>> {
    return apiClient.post<ApiResponse<null>, ApiResponse<null>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.GROUPS}/${encodeURIComponent(groupId)}/posts/${encodeURIComponent(postId)}/reject`,
      { reason },
    );
  }

  async pinPost(groupId: string, postId: string): Promise<ApiResponse<Post>> {
    return apiClient.post<ApiResponse<Post>, ApiResponse<Post>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.GROUPS}/${encodeURIComponent(groupId)}/posts/${encodeURIComponent(postId)}/pin`,
    );
  }

  async unpinPost(groupId: string, postId: string): Promise<ApiResponse<Post>> {
    return apiClient.delete<ApiResponse<Post>, ApiResponse<Post>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.GROUPS}/${encodeURIComponent(groupId)}/posts/${encodeURIComponent(postId)}/pin`,
    );
  }

  async getAdminGroupStatistics(): Promise<ApiResponse<AdminGroupStatistics>> {
    return apiClient.get<
      ApiResponse<AdminGroupStatistics>,
      ApiResponse<AdminGroupStatistics>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_GROUPS}/statistics`);
  }

  async getAdminGroups(
    params: AdminGroupsQueryParams,
  ): Promise<ApiResponse<AdminGroupItem[]>> {
    return apiClient.get<ApiResponse<AdminGroupItem[]>, ApiResponse<AdminGroupItem[]>>(
      CORE_CONSTANTS.API_ENDPOINTS.ADMIN_GROUPS,
      { params },
    );
  }

  async getAdminGroupDetail(groupId: string): Promise<ApiResponse<AdminGroupDetail>> {
    return apiClient.get<ApiResponse<AdminGroupDetail>, ApiResponse<AdminGroupDetail>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_GROUPS}/${encodeURIComponent(groupId)}`,
    );
  }

  async getAdminGroupMembers(
    groupId: string,
    params: GroupMembersQueryParams,
  ): Promise<ApiResponse<GroupMemberItem[]>> {
    return apiClient.get<ApiResponse<GroupMemberItem[]>, ApiResponse<GroupMemberItem[]>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_GROUPS}/${encodeURIComponent(groupId)}/members`,
      { params },
    );
  }

  async getAdminGroupPosts(
    groupId: string,
    params: AdminGroupPostsQueryParams,
  ): Promise<ApiResponse<Post[]>> {
    return apiClient.get<ApiResponse<Post[]>, ApiResponse<Post[]>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_GROUPS}/${encodeURIComponent(groupId)}/posts`,
      { params },
    );
  }

  async lockAdminGroup(
    groupId: string,
    reason: string,
  ): Promise<ApiResponse<AdminGroupDetail>> {
    return apiClient.patch<ApiResponse<AdminGroupDetail>, ApiResponse<AdminGroupDetail>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_GROUPS}/${encodeURIComponent(groupId)}/lock`,
      { reason },
    );
  }

  async unlockAdminGroup(groupId: string): Promise<ApiResponse<AdminGroupDetail>> {
    return apiClient.patch<ApiResponse<AdminGroupDetail>, ApiResponse<AdminGroupDetail>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_GROUPS}/${encodeURIComponent(groupId)}/unlock`,
    );
  }

  async flagAdminGroupViolation(
    groupId: string,
    reason: string,
  ): Promise<ApiResponse<AdminGroupDetail>> {
    return apiClient.patch<ApiResponse<AdminGroupDetail>, ApiResponse<AdminGroupDetail>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_GROUPS}/${encodeURIComponent(groupId)}/violation`,
      { reason },
    );
  }

  async clearAdminGroupViolation(
    groupId: string,
  ): Promise<ApiResponse<AdminGroupDetail>> {
    return apiClient.patch<ApiResponse<AdminGroupDetail>, ApiResponse<AdminGroupDetail>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_GROUPS}/${encodeURIComponent(groupId)}/violation/clear`,
    );
  }

  async flagAdminGroupAvatarViolation(
    groupId: string,
    reason: string,
  ): Promise<ApiResponse<AdminGroupDetail>> {
    return apiClient.patch<ApiResponse<AdminGroupDetail>, ApiResponse<AdminGroupDetail>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_GROUPS}/${encodeURIComponent(groupId)}/avatar-violation`,
      { reason },
    );
  }

  async clearAdminGroupAvatarViolation(
    groupId: string,
  ): Promise<ApiResponse<AdminGroupDetail>> {
    return apiClient.patch<ApiResponse<AdminGroupDetail>, ApiResponse<AdminGroupDetail>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_GROUPS}/${encodeURIComponent(groupId)}/avatar-violation/clear`,
    );
  }

  async flagAdminGroupCoverViolation(
    groupId: string,
    reason: string,
  ): Promise<ApiResponse<AdminGroupDetail>> {
    return apiClient.patch<ApiResponse<AdminGroupDetail>, ApiResponse<AdminGroupDetail>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_GROUPS}/${encodeURIComponent(groupId)}/cover-violation`,
      { reason },
    );
  }

  async clearAdminGroupCoverViolation(
    groupId: string,
  ): Promise<ApiResponse<AdminGroupDetail>> {
    return apiClient.patch<ApiResponse<AdminGroupDetail>, ApiResponse<AdminGroupDetail>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_GROUPS}/${encodeURIComponent(groupId)}/cover-violation/clear`,
    );
  }

  async updateAdminGroupSettings(
    groupId: string,
    payload: AdminUpdateGroupSettingsPayload,
  ): Promise<ApiResponse<AdminGroupDetail>> {
    return apiClient.patch<ApiResponse<AdminGroupDetail>, ApiResponse<AdminGroupDetail>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_GROUPS}/${encodeURIComponent(groupId)}/settings`,
      payload,
    );
  }

  async removeAdminGroup(groupId: string, reason: string): Promise<ApiResponse<null>> {
    return apiClient.delete<ApiResponse<null>, ApiResponse<null>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_GROUPS}/${encodeURIComponent(groupId)}`,
      { data: { reason } },
    );
  }
}

export const groupRepository = new GroupRepository();
