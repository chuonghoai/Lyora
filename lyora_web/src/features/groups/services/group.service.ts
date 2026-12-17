import type { PaginationMeta } from '@/core';
import {
  adminGroupReasonSchema,
  createGroupSchema,
  rejectGroupReasonSchema,
  updateGroupSchema,
} from '../models/group.model';
import { groupRepository, type IGroupRepository } from '../repositories/group.repository';
import type {
  AdminGroupDetail,
  AdminGroupPostsQueryParams,
  AdminGroupStatistics,
  AdminGroupsQueryParams,
  AdminUpdateGroupSettingsPayload,
  CreateGroupPayload,
  GroupBulkActionResult,
  GroupDetail,
  GroupMemberItem,
  GroupMemberRole,
  GroupMembersQueryParams,
  GroupMyPostsQueryParams,
  GroupMyPostsResult,
  GroupsQueryParams,
  JoinGroupPayload,
  PaginatedAdminGroupsResult,
  PaginatedGroupJoinRequestsResult,
  PaginatedGroupMembersResult,
  PaginatedGroupPostsResult,
  PaginatedGroupsResult,
  UpdateGroupPayload,
} from '../types/group.types';
import type { Post } from '@/features/posts';

function buildFallbackMeta(page: number, limit: number, count: number): PaginationMeta {
  return {
    page,
    limit,
    totalItems: count,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: page > 1,
  };
}

export class GroupService {
  private repository: IGroupRepository;

  constructor(repository: IGroupRepository = groupRepository) {
    this.repository = repository;
  }

  async uploadGroupImage(file: File): Promise<{ url: string; publicId: string }> {
    const response = await this.repository.uploadGroupImage(file);
    return response.data;
  }

  async createGroup(payload: CreateGroupPayload): Promise<GroupDetail> {
    const parsed = createGroupSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error(
        parsed.error.issues[0]?.message ?? 'Thông tin hội nhóm chưa hợp lệ',
      );
    }
    const response = await this.repository.createGroup(parsed.data);
    return response.data;
  }

  async getGroups(params: GroupsQueryParams = {}): Promise<PaginatedGroupsResult> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 12;
    const response = await this.repository.getGroups({
      ...params,
      page,
      limit,
      search: params.search?.trim() || undefined,
    });
    const items = response.data ?? [];
    return {
      items,
      meta: response.meta ?? buildFallbackMeta(page, limit, items.length),
    };
  }

  async getGroupDetail(groupId: string): Promise<GroupDetail> {
    const response = await this.repository.getGroupDetail(groupId);
    return response.data;
  }

  async updateGroup(groupId: string, payload: UpdateGroupPayload): Promise<GroupDetail> {
    const parsed = updateGroupSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error(
        parsed.error.issues[0]?.message ?? 'Thông tin cập nhật nhóm chưa hợp lệ',
      );
    }
    const response = await this.repository.updateGroup(groupId, parsed.data);
    return response.data;
  }

  async deleteGroup(groupId: string): Promise<void> {
    await this.repository.deleteGroup(groupId);
  }

  async joinGroup(groupId: string, payload?: JoinGroupPayload): Promise<GroupDetail> {
    const response = await this.repository.joinGroup(groupId, payload);
    return response.data;
  }

  async cancelJoinRequest(groupId: string): Promise<void> {
    await this.repository.cancelJoinRequest(groupId);
  }

  async leaveGroup(groupId: string): Promise<void> {
    await this.repository.leaveGroup(groupId);
  }

  async getMembers(
    groupId: string,
    params: GroupMembersQueryParams = {},
  ): Promise<PaginatedGroupMembersResult> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 20;
    const response = await this.repository.getMembers(groupId, {
      ...params,
      page,
      limit,
      search: params.search?.trim() || undefined,
    });
    const items = response.data ?? [];
    return {
      items,
      meta: response.meta ?? buildFallbackMeta(page, limit, items.length),
    };
  }

  async getJoinRequests(
    groupId: string,
    params: GroupMembersQueryParams = {},
  ): Promise<PaginatedGroupJoinRequestsResult> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 20;
    const response = await this.repository.getJoinRequests(groupId, {
      ...params,
      page,
      limit,
      search: params.search?.trim() || undefined,
    });
    const items = response.data ?? [];
    return {
      items,
      meta: response.meta ?? buildFallbackMeta(page, limit, items.length),
    };
  }

  async approveJoinRequest(groupId: string, memberId: string): Promise<GroupMemberItem> {
    const response = await this.repository.approveJoinRequest(groupId, memberId);
    return response.data;
  }

  async rejectJoinRequest(
    groupId: string,
    memberId: string,
    reason?: string,
  ): Promise<void> {
    await this.repository.rejectJoinRequest(groupId, memberId, reason?.trim() || undefined);
  }

  async approveAllJoinRequests(groupId: string): Promise<GroupBulkActionResult> {
    const response = await this.repository.approveAllJoinRequests(groupId);
    return response.data;
  }

  async rejectAllJoinRequests(
    groupId: string,
    reason?: string,
  ): Promise<GroupBulkActionResult> {
    const response = await this.repository.rejectAllJoinRequests(
      groupId,
      reason?.trim() || undefined,
    );
    return response.data;
  }

  async updateMemberRole(
    groupId: string,
    userId: string,
    role: GroupMemberRole,
  ): Promise<GroupMemberItem> {
    const response = await this.repository.updateMemberRole(groupId, userId, role);
    return response.data;
  }

  async removeMember(groupId: string, userId: string): Promise<void> {
    await this.repository.removeMember(groupId, userId);
  }

  async inviteFriends(
    groupId: string,
    userIds: string[],
  ): Promise<{ invitedCount: number }> {
    const response = await this.repository.inviteFriends(groupId, userIds);
    return response.data;
  }

  async respondInvitation(
    groupId: string,
    action: 'ACCEPT' | 'DECLINE',
  ): Promise<GroupDetail | null> {
    const response = await this.repository.respondInvitation(groupId, action);
    return response.data ?? null;
  }

  async getPendingPosts(
    groupId: string,
    params: GroupMembersQueryParams = {},
  ): Promise<PaginatedGroupPostsResult> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 10;
    const response = await this.repository.getPendingPosts(groupId, {
      ...params,
      page,
      limit,
    });
    const items = response.data ?? [];
    return {
      items,
      meta: response.meta ?? buildFallbackMeta(page, limit, items.length),
    };
  }

  async approveAllPendingPosts(groupId: string): Promise<GroupBulkActionResult> {
    const response = await this.repository.approveAllPendingPosts(groupId);
    return response.data;
  }

  async rejectAllPendingPosts(
    groupId: string,
    reason: string,
  ): Promise<GroupBulkActionResult> {
    const parsed = rejectGroupReasonSchema.safeParse({ reason });
    if (!parsed.success) {
      throw new Error(
        parsed.error.issues[0]?.message ?? 'Lý do từ chối bài viết chưa hợp lệ',
      );
    }
    const response = await this.repository.rejectAllPendingPosts(
      groupId,
      parsed.data.reason,
    );
    return response.data;
  }

  async getMyPosts(
    groupId: string,
    params: GroupMyPostsQueryParams = {},
  ): Promise<GroupMyPostsResult> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 10;
    const response = await this.repository.getMyPosts(groupId, {
      page,
      limit,
      status: params.status ?? 'published',
    });
    return response.data;
  }

  async approvePost(groupId: string, postId: string): Promise<Post> {
    const response = await this.repository.approvePost(groupId, postId);
    return response.data;
  }

  async rejectPost(groupId: string, postId: string, reason: string): Promise<void> {
    const parsed = rejectGroupReasonSchema.safeParse({ reason });
    if (!parsed.success) {
      throw new Error(
        parsed.error.issues[0]?.message ?? 'Lý do từ chối bài viết chưa hợp lệ',
      );
    }
    await this.repository.rejectPost(groupId, postId, parsed.data.reason);
  }

  async pinPost(groupId: string, postId: string): Promise<Post> {
    const response = await this.repository.pinPost(groupId, postId);
    return response.data;
  }

  async unpinPost(groupId: string, postId: string): Promise<Post> {
    const response = await this.repository.unpinPost(groupId, postId);
    return response.data;
  }

  async getAdminGroupStatistics(): Promise<AdminGroupStatistics> {
    const response = await this.repository.getAdminGroupStatistics();
    return response.data;
  }

  async getAdminGroups(
    params: AdminGroupsQueryParams = {},
  ): Promise<PaginatedAdminGroupsResult> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 10;
    const cleanParams: AdminGroupsQueryParams = {
      page,
      limit,
      ...(params.search?.trim() ? { search: params.search.trim() } : {}),
      ...(params.privacy ? { privacy: params.privacy } : {}),
      ...(params.joinPolicy ? { joinPolicy: params.joinPolicy } : {}),
      ...(params.status && params.status !== 'ALL' ? { status: params.status } : {}),
      ...(params.requirePostApproval
        ? { requirePostApproval: params.requirePostApproval }
        : {}),
    };
    const response = await this.repository.getAdminGroups(cleanParams);
    const items = response.data ?? [];
    return {
      items,
      meta: response.meta ?? buildFallbackMeta(page, limit, items.length),
    };
  }

  async getAdminGroupDetail(groupId: string): Promise<AdminGroupDetail> {
    const response = await this.repository.getAdminGroupDetail(groupId);
    return response.data;
  }

  async getAdminGroupMembers(
    groupId: string,
    params: GroupMembersQueryParams = {},
  ): Promise<PaginatedGroupMembersResult> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 20;
    const response = await this.repository.getAdminGroupMembers(groupId, {
      ...params,
      page,
      limit,
      search: params.search?.trim() || undefined,
    });
    const items = response.data ?? [];
    return {
      items,
      meta: response.meta ?? buildFallbackMeta(page, limit, items.length),
    };
  }

  async getAdminGroupPosts(
    groupId: string,
    params: AdminGroupPostsQueryParams = {},
  ): Promise<PaginatedGroupPostsResult> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 10;
    const response = await this.repository.getAdminGroupPosts(groupId, {
      page,
      limit,
      ...(params.search?.trim() ? { search: params.search.trim() } : {}),
      ...(params.filter && params.filter !== 'ALL' ? { filter: params.filter } : {}),
    });
    const items = response.data ?? [];
    return {
      items,
      meta: response.meta ?? buildFallbackMeta(page, limit, items.length),
    };
  }

  async lockAdminGroup(groupId: string, reason: string): Promise<AdminGroupDetail> {
    const parsed = adminGroupReasonSchema.safeParse({ reason });
    if (!parsed.success) {
      throw new Error(
        parsed.error.issues[0]?.message ?? 'Lý do tạm khóa nhóm chưa hợp lệ',
      );
    }
    const response = await this.repository.lockAdminGroup(groupId, parsed.data.reason);
    return response.data;
  }

  async unlockAdminGroup(groupId: string): Promise<AdminGroupDetail> {
    const response = await this.repository.unlockAdminGroup(groupId);
    return response.data;
  }

  async flagAdminGroupViolation(
    groupId: string,
    reason: string,
  ): Promise<AdminGroupDetail> {
    const parsed = adminGroupReasonSchema.safeParse({ reason });
    if (!parsed.success) {
      throw new Error(
        parsed.error.issues[0]?.message ?? 'Lý do đánh dấu vi phạm nhóm chưa hợp lệ',
      );
    }
    const response = await this.repository.flagAdminGroupViolation(
      groupId,
      parsed.data.reason,
    );
    return response.data;
  }

  async clearAdminGroupViolation(groupId: string): Promise<AdminGroupDetail> {
    const response = await this.repository.clearAdminGroupViolation(groupId);
    return response.data;
  }

  async flagAdminGroupAvatarViolation(
    groupId: string,
    reason: string,
  ): Promise<AdminGroupDetail> {
    const parsed = adminGroupReasonSchema.safeParse({ reason });
    if (!parsed.success) {
      throw new Error(
        parsed.error.issues[0]?.message ??
          'Lý do đánh dấu vi phạm ảnh đại diện chưa hợp lệ',
      );
    }
    const response = await this.repository.flagAdminGroupAvatarViolation(
      groupId,
      parsed.data.reason,
    );
    return response.data;
  }

  async clearAdminGroupAvatarViolation(groupId: string): Promise<AdminGroupDetail> {
    const response = await this.repository.clearAdminGroupAvatarViolation(groupId);
    return response.data;
  }

  async flagAdminGroupCoverViolation(
    groupId: string,
    reason: string,
  ): Promise<AdminGroupDetail> {
    const parsed = adminGroupReasonSchema.safeParse({ reason });
    if (!parsed.success) {
      throw new Error(
        parsed.error.issues[0]?.message ?? 'Lý do đánh dấu vi phạm ảnh bìa chưa hợp lệ',
      );
    }
    const response = await this.repository.flagAdminGroupCoverViolation(
      groupId,
      parsed.data.reason,
    );
    return response.data;
  }

  async clearAdminGroupCoverViolation(groupId: string): Promise<AdminGroupDetail> {
    const response = await this.repository.clearAdminGroupCoverViolation(groupId);
    return response.data;
  }

  async updateAdminGroupSettings(
    groupId: string,
    payload: AdminUpdateGroupSettingsPayload,
  ): Promise<AdminGroupDetail> {
    const response = await this.repository.updateAdminGroupSettings(groupId, payload);
    return response.data;
  }

  async removeAdminGroup(groupId: string, reason: string): Promise<void> {
    const parsed = adminGroupReasonSchema.safeParse({ reason });
    if (!parsed.success) {
      throw new Error(
        parsed.error.issues[0]?.message ?? 'Lý do giải tán nhóm chưa hợp lệ',
      );
    }
    await this.repository.removeAdminGroup(groupId, parsed.data.reason);
  }
}

export const groupService = new GroupService();
