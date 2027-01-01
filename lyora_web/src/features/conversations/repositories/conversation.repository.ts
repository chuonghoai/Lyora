import { apiClient, CORE_CONSTANTS, type ApiResponse } from '@/core';
import type {
  AddGroupMembersPayload,
  AddGroupMembersResponse,
  ConversationDetail,
  ConversationMember,
  ConversationQueryParams,
  ConversationSummary,
  CreateDirectConversationPayload,
  CreateGroupConversationPayload,
  DissolveGroupPayload,
  GroupActionResponse,
  GroupBanItem,
  ConversationJoinRequestItem,
  LeaveGroupPayload,
  PendingBlockedGroupInvitation,
  RemoveGroupMemberPayload,
  TransferGroupOwnershipPayload,
  UpdateGroupTitlePayload,
  UploadGroupAvatarResponse,
} from '../types/conversation.types';

export interface IConversationRepository {
  getConversations(
    params?: ConversationQueryParams,
  ): Promise<ApiResponse<ConversationSummary[]>>;
  getConversationDetail(id: string): Promise<ApiResponse<ConversationDetail>>;
  createDirectConversation(
    payload: CreateDirectConversationPayload,
  ): Promise<ApiResponse<ConversationSummary>>;
  createGroupConversation(
    payload: CreateGroupConversationPayload,
  ): Promise<ApiResponse<ConversationDetail>>;
  uploadGroupAvatar(
    file: File,
  ): Promise<ApiResponse<UploadGroupAvatarResponse>>;
  updateGroupTitle(
    payload: UpdateGroupTitlePayload,
  ): Promise<ApiResponse<ConversationDetail>>;
  addGroupMembers(
    payload: AddGroupMembersPayload,
  ): Promise<ApiResponse<AddGroupMembersResponse>>;
  getGroupMembers(
    conversationId: string,
    params?: { page?: number; limit?: number; search?: string },
  ): Promise<ApiResponse<ConversationMember[]>>;
  updateAiSummarySetting(
    conversationId: string,
    enabled: boolean,
  ): Promise<ApiResponse<ConversationDetail>>;
  respondAiSummaryRequest(
    conversationId: string,
    accept: boolean,
  ): Promise<ApiResponse<ConversationDetail>>;
  cancelAiSummaryRequest(
    conversationId: string,
  ): Promise<ApiResponse<ConversationDetail>>;
  updateGroupSettings(
    conversationId: string,
    requireJoinApproval: boolean,
  ): Promise<ApiResponse<ConversationDetail>>;
  getGroupBans(conversationId: string): Promise<ApiResponse<GroupBanItem[]>>;
  banGroupMember(
    conversationId: string,
    userId: string,
    reason?: string,
  ): Promise<ApiResponse<ConversationDetail>>;
  unbanGroupMember(
    conversationId: string,
    userId: string,
  ): Promise<ApiResponse<{ success: boolean }>>;
  getJoinRequests(
    conversationId: string,
  ): Promise<ApiResponse<ConversationJoinRequestItem[]>>;
  approveJoinRequest(
    conversationId: string,
    requestId: string,
  ): Promise<ApiResponse<{ status: 'APPROVED' | 'PENDING_USER_CONSENT' }>>;
  rejectJoinRequest(
    conversationId: string,
    requestId: string,
  ): Promise<ApiResponse<{ success: boolean }>>;
  getPendingBlockedInvitations(): Promise<
    ApiResponse<PendingBlockedGroupInvitation[]>
  >;
  respondBlockedInvitationConsent(
    requestId: string,
    accept: boolean,
  ): Promise<ApiResponse<{ success: boolean; conversationId: string }>>;
  removeMember(
    payload: RemoveGroupMemberPayload,
  ): Promise<ApiResponse<ConversationDetail>>;
  transferOwnership(
    payload: TransferGroupOwnershipPayload,
  ): Promise<ApiResponse<ConversationDetail>>;
  leaveGroup(
    payload: LeaveGroupPayload,
  ): Promise<ApiResponse<GroupActionResponse>>;
  dissolveGroup(
    payload: DissolveGroupPayload,
  ): Promise<ApiResponse<GroupActionResponse>>;
}

export class ConversationRepository implements IConversationRepository {
  async getConversations(
    params?: ConversationQueryParams,
  ): Promise<ApiResponse<ConversationSummary[]>> {
    return apiClient.get<
      ApiResponse<ConversationSummary[]>,
      ApiResponse<ConversationSummary[]>
    >(CORE_CONSTANTS.API_ENDPOINTS.CONVERSATIONS, { params });
  }

  async getConversationDetail(
    id: string,
  ): Promise<ApiResponse<ConversationDetail>> {
    return apiClient.get<
      ApiResponse<ConversationDetail>,
      ApiResponse<ConversationDetail>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.CONVERSATIONS}/${encodeURIComponent(id)}`);
  }

  async createDirectConversation(
    payload: CreateDirectConversationPayload,
  ): Promise<ApiResponse<ConversationSummary>> {
    return apiClient.post<
      ApiResponse<ConversationSummary>,
      ApiResponse<ConversationSummary>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.CONVERSATIONS}/direct`, payload);
  }

  async createGroupConversation(
    payload: CreateGroupConversationPayload,
  ): Promise<ApiResponse<ConversationDetail>> {
    const headers = payload.idempotencyKey
      ? { 'x-idempotency-key': payload.idempotencyKey }
      : undefined;
    return apiClient.post<
      ApiResponse<ConversationDetail>,
      ApiResponse<ConversationDetail>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.CONVERSATIONS}/group`, payload, {
      headers,
    });
  }

  async uploadGroupAvatar(
    file: File,
  ): Promise<ApiResponse<UploadGroupAvatarResponse>> {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient.post<
      ApiResponse<UploadGroupAvatarResponse>,
      ApiResponse<UploadGroupAvatarResponse>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.CONVERSATIONS}/group-avatar`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  }

  async updateGroupTitle(
    payload: UpdateGroupTitlePayload,
  ): Promise<ApiResponse<ConversationDetail>> {
    const body: { title?: string; avatarUrl?: string | null } = {};
    if (payload.title !== undefined) body.title = payload.title;
    if (payload.avatarUrl !== undefined) body.avatarUrl = payload.avatarUrl;
    return apiClient.patch<
      ApiResponse<ConversationDetail>,
      ApiResponse<ConversationDetail>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.CONVERSATIONS}/${encodeURIComponent(payload.conversationId)}/title`,
      body,
    );
  }

  async addGroupMembers(
    payload: AddGroupMembersPayload,
  ): Promise<ApiResponse<AddGroupMembersResponse>> {
    return apiClient.post<
      ApiResponse<AddGroupMembersResponse>,
      ApiResponse<AddGroupMembersResponse>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.CONVERSATIONS}/${encodeURIComponent(payload.conversationId)}/members`,
      { memberIds: payload.memberIds },
    );
  }

  async getGroupMembers(
    conversationId: string,
    params?: { page?: number; limit?: number; search?: string },
  ): Promise<ApiResponse<ConversationMember[]>> {
    return apiClient.get<
      ApiResponse<ConversationMember[]>,
      ApiResponse<ConversationMember[]>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.CONVERSATIONS}/${encodeURIComponent(conversationId)}/members`,
      { params },
    );
  }

  async updateAiSummarySetting(
    conversationId: string,
    enabled: boolean,
  ): Promise<ApiResponse<ConversationDetail>> {
    return apiClient.patch<
      ApiResponse<ConversationDetail>,
      ApiResponse<ConversationDetail>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.CONVERSATIONS}/${encodeURIComponent(conversationId)}/ai-summary`,
      { enabled },
    );
  }

  async respondAiSummaryRequest(
    conversationId: string,
    accept: boolean,
  ): Promise<ApiResponse<ConversationDetail>> {
    return apiClient.post<
      ApiResponse<ConversationDetail>,
      ApiResponse<ConversationDetail>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.CONVERSATIONS}/${encodeURIComponent(conversationId)}/ai-summary/respond`,
      { accept },
    );
  }

  async cancelAiSummaryRequest(
    conversationId: string,
  ): Promise<ApiResponse<ConversationDetail>> {
    return apiClient.delete<
      ApiResponse<ConversationDetail>,
      ApiResponse<ConversationDetail>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.CONVERSATIONS}/${encodeURIComponent(conversationId)}/ai-summary/pending`,
    );
  }

  async updateGroupSettings(
    conversationId: string,
    requireJoinApproval: boolean,
  ): Promise<ApiResponse<ConversationDetail>> {
    return apiClient.patch<
      ApiResponse<ConversationDetail>,
      ApiResponse<ConversationDetail>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.CONVERSATIONS}/${encodeURIComponent(conversationId)}/settings`,
      { requireJoinApproval },
    );
  }

  async getGroupBans(
    conversationId: string,
  ): Promise<ApiResponse<GroupBanItem[]>> {
    return apiClient.get<
      ApiResponse<GroupBanItem[]>,
      ApiResponse<GroupBanItem[]>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.CONVERSATIONS}/${encodeURIComponent(conversationId)}/bans`);
  }

  async banGroupMember(
    conversationId: string,
    userId: string,
    reason?: string,
  ): Promise<ApiResponse<ConversationDetail>> {
    return apiClient.post<
      ApiResponse<ConversationDetail>,
      ApiResponse<ConversationDetail>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.CONVERSATIONS}/${encodeURIComponent(conversationId)}/bans`, {
      userId,
      reason,
    });
  }

  async unbanGroupMember(
    conversationId: string,
    userId: string,
  ): Promise<ApiResponse<{ success: boolean }>> {
    return apiClient.delete<
      ApiResponse<{ success: boolean }>,
      ApiResponse<{ success: boolean }>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.CONVERSATIONS}/${encodeURIComponent(conversationId)}/bans/${encodeURIComponent(userId)}`,
    );
  }

  async getJoinRequests(
    conversationId: string,
  ): Promise<ApiResponse<ConversationJoinRequestItem[]>> {
    return apiClient.get<
      ApiResponse<ConversationJoinRequestItem[]>,
      ApiResponse<ConversationJoinRequestItem[]>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.CONVERSATIONS}/${encodeURIComponent(conversationId)}/join-requests`,
    );
  }

  async approveJoinRequest(
    conversationId: string,
    requestId: string,
  ): Promise<ApiResponse<{ status: 'APPROVED' | 'PENDING_USER_CONSENT' }>> {
    return apiClient.post<
      ApiResponse<{ status: 'APPROVED' | 'PENDING_USER_CONSENT' }>,
      ApiResponse<{ status: 'APPROVED' | 'PENDING_USER_CONSENT' }>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.CONVERSATIONS}/${encodeURIComponent(conversationId)}/join-requests/${encodeURIComponent(requestId)}/approve`,
    );
  }

  async rejectJoinRequest(
    conversationId: string,
    requestId: string,
  ): Promise<ApiResponse<{ success: boolean }>> {
    return apiClient.post<
      ApiResponse<{ success: boolean }>,
      ApiResponse<{ success: boolean }>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.CONVERSATIONS}/${encodeURIComponent(conversationId)}/join-requests/${encodeURIComponent(requestId)}/reject`,
    );
  }

  async getPendingBlockedInvitations(): Promise<
    ApiResponse<PendingBlockedGroupInvitation[]>
  > {
    return apiClient.get<
      ApiResponse<PendingBlockedGroupInvitation[]>,
      ApiResponse<PendingBlockedGroupInvitation[]>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.CONVERSATIONS}/invitations/pending`);
  }

  async respondBlockedInvitationConsent(
    requestId: string,
    accept: boolean,
  ): Promise<ApiResponse<{ success: boolean; conversationId: string }>> {
    return apiClient.post<
      ApiResponse<{ success: boolean; conversationId: string }>,
      ApiResponse<{ success: boolean; conversationId: string }>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.CONVERSATIONS}/invitations/${encodeURIComponent(requestId)}/consent`,
      { accept },
    );
  }

  async removeMember(
    payload: RemoveGroupMemberPayload,
  ): Promise<ApiResponse<ConversationDetail>> {
    return apiClient.delete<
      ApiResponse<ConversationDetail>,
      ApiResponse<ConversationDetail>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.CONVERSATIONS}/${encodeURIComponent(payload.conversationId)}/members/${encodeURIComponent(payload.userId)}`,
    );
  }

  async transferOwnership(
    payload: TransferGroupOwnershipPayload,
  ): Promise<ApiResponse<ConversationDetail>> {
    return apiClient.post<
      ApiResponse<ConversationDetail>,
      ApiResponse<ConversationDetail>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.CONVERSATIONS}/${encodeURIComponent(payload.conversationId)}/transfer-owner`,
      { newOwnerId: payload.newOwnerId },
    );
  }

  async leaveGroup(
    payload: LeaveGroupPayload,
  ): Promise<ApiResponse<GroupActionResponse>> {
    return apiClient.post<
      ApiResponse<GroupActionResponse>,
      ApiResponse<GroupActionResponse>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.CONVERSATIONS}/${encodeURIComponent(payload.conversationId)}/leave`,
      { newOwnerId: payload.newOwnerId },
    );
  }

  async dissolveGroup(
    payload: DissolveGroupPayload,
  ): Promise<ApiResponse<GroupActionResponse>> {
    return apiClient.delete<
      ApiResponse<GroupActionResponse>,
      ApiResponse<GroupActionResponse>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.CONVERSATIONS}/${encodeURIComponent(payload.conversationId)}`);
  }
}

export const conversationRepository = new ConversationRepository();
