import type { PaginationMeta } from '@/core';
import {
  conversationRepository,
  type IConversationRepository,
} from '../repositories/conversation.repository';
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
  PaginatedGroupMembers,
  PendingBlockedGroupInvitation,
  RemoveGroupMemberPayload,
  TransferGroupOwnershipPayload,
  UpdateGroupTitlePayload,
  UploadGroupAvatarResponse,
} from '../types/conversation.types';

export class ConversationService {
  private readonly repository: IConversationRepository;

  constructor(
    repository: IConversationRepository = conversationRepository,
  ) {
    this.repository = repository;
  }

  async getConversations(
    params?: ConversationQueryParams,
  ): Promise<ConversationSummary[]> {
    const response = await this.repository.getConversations(params);
    return response.data ?? [];
  }

  async getConversationDetail(id: string): Promise<ConversationDetail> {
    const response = await this.repository.getConversationDetail(id);
    return response.data;
  }

  async createDirectConversation(
    payload: CreateDirectConversationPayload,
  ): Promise<ConversationSummary> {
    const response = await this.repository.createDirectConversation(payload);
    return response.data;
  }

  async createGroupConversation(
    payload: CreateGroupConversationPayload,
  ): Promise<ConversationDetail> {
    const response = await this.repository.createGroupConversation(payload);
    return response.data;
  }

  async uploadGroupAvatar(file: File): Promise<UploadGroupAvatarResponse> {
    const response = await this.repository.uploadGroupAvatar(file);
    return response.data;
  }

  async updateGroupTitle(
    payload: UpdateGroupTitlePayload,
  ): Promise<ConversationDetail> {
    const response = await this.repository.updateGroupTitle(payload);
    return response.data;
  }

  async addGroupMembers(
    payload: AddGroupMembersPayload,
  ): Promise<AddGroupMembersResponse> {
    const response = await this.repository.addGroupMembers(payload);
    return response.data;
  }

  async getGroupMembers(
    conversationId: string,
    params?: { page?: number; limit?: number; search?: string },
  ): Promise<PaginatedGroupMembers> {
    const page = params?.page ?? 1;
    const limit = params?.limit ?? 20;
    const response = await this.repository.getGroupMembers(conversationId, params);
    const raw = response.data as unknown;
    const items: ConversationMember[] = Array.isArray(raw)
      ? raw
      : Array.isArray((raw as { items?: unknown } | null)?.items)
        ? (raw as { items: ConversationMember[] }).items
        : [];
    const meta: PaginationMeta =
      response.meta ??
      (raw as { meta?: PaginationMeta } | null)?.meta ?? {
        page,
        limit,
        totalItems: items.length,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: page > 1,
      };
    return { items, meta };
  }

  async updateAiSummarySetting(
    conversationId: string,
    enabled: boolean,
  ): Promise<ConversationDetail> {
    const response = await this.repository.updateAiSummarySetting(conversationId, enabled);
    return response.data;
  }

  async respondAiSummaryRequest(
    conversationId: string,
    accept: boolean,
  ): Promise<ConversationDetail> {
    const response = await this.repository.respondAiSummaryRequest(conversationId, accept);
    return response.data;
  }

  async cancelAiSummaryRequest(
    conversationId: string,
  ): Promise<ConversationDetail> {
    const response = await this.repository.cancelAiSummaryRequest(conversationId);
    return response.data;
  }

  async updateGroupSettings(
    conversationId: string,
    requireJoinApproval: boolean,
  ): Promise<ConversationDetail> {
    const response = await this.repository.updateGroupSettings(
      conversationId,
      requireJoinApproval,
    );
    return response.data;
  }

  async getGroupBans(conversationId: string): Promise<GroupBanItem[]> {
    const response = await this.repository.getGroupBans(conversationId);
    return response.data ?? [];
  }

  async banGroupMember(
    conversationId: string,
    userId: string,
    reason?: string,
  ): Promise<ConversationDetail> {
    const response = await this.repository.banGroupMember(conversationId, userId, reason);
    return response.data;
  }

  async unbanGroupMember(
    conversationId: string,
    userId: string,
  ): Promise<{ success: boolean }> {
    const response = await this.repository.unbanGroupMember(conversationId, userId);
    return response.data;
  }

  async getJoinRequests(conversationId: string): Promise<ConversationJoinRequestItem[]> {
    const response = await this.repository.getJoinRequests(conversationId);
    return response.data ?? [];
  }

  async approveJoinRequest(
    conversationId: string,
    requestId: string,
  ): Promise<{ status: 'APPROVED' | 'PENDING_USER_CONSENT' }> {
    const response = await this.repository.approveJoinRequest(conversationId, requestId);
    return response.data;
  }

  async rejectJoinRequest(
    conversationId: string,
    requestId: string,
  ): Promise<{ success: boolean }> {
    const response = await this.repository.rejectJoinRequest(conversationId, requestId);
    return response.data;
  }

  async getPendingBlockedInvitations(): Promise<PendingBlockedGroupInvitation[]> {
    const response = await this.repository.getPendingBlockedInvitations();
    return response.data ?? [];
  }

  async respondBlockedInvitationConsent(
    requestId: string,
    accept: boolean,
  ): Promise<{ success: boolean; conversationId: string }> {
    const response = await this.repository.respondBlockedInvitationConsent(
      requestId,
      accept,
    );
    return response.data;
  }

  async removeMember(
    payload: RemoveGroupMemberPayload,
  ): Promise<ConversationDetail> {
    const response = await this.repository.removeMember(payload);
    return response.data;
  }

  async transferOwnership(
    payload: TransferGroupOwnershipPayload,
  ): Promise<ConversationDetail> {
    const response = await this.repository.transferOwnership(payload);
    return response.data;
  }

  async leaveGroup(
    payload: LeaveGroupPayload,
  ): Promise<GroupActionResponse> {
    const response = await this.repository.leaveGroup(payload);
    return response.data;
  }

  async dissolveGroup(
    payload: DissolveGroupPayload,
  ): Promise<GroupActionResponse> {
    const response = await this.repository.dissolveGroup(payload);
    return response.data;
  }
}

export const conversationService = new ConversationService();
