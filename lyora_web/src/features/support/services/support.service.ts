import type { PaginationMeta } from '@/core';
import {
  supportRepository,
  type PaginatedSupportApiResponse,
  type SupportRepository,
} from '../repositories/support.repository';
import type {
  AdminSearchAdminsQueryParams,
  AdminSupportConversationsQueryParams,
  AdminSupportPendingCountResponse,
  AdminSupportRequestsQueryParams,
  ClientSupportConversationsQueryParams,
  ClientSupportRequestsQueryParams,
  CreateAdminDirectConversationPayload,
  CreateAdminGroupConversationPayload,
  CreateSupportRequestPayload,
  DissolveAdminGroupResponse,
  LeaveAdminGroupResponse,
  PaginatedSupportResult,
  SupportConversationDetail,
  SupportConversationMember,
  SupportConversationSummary,
  SupportRequestAttachment,
  SupportRequestDetail,
  SupportRequestItem,
  SupportRequestStatus,
  SupportUserSummary,
  UploadAdminGroupAvatarResponse,
} from '../types/support.types';

function unwrapPaginatedSupportResponse<T>(
  response: PaginatedSupportApiResponse<T>,
  params: { page?: number; limit?: number } = {},
): PaginatedSupportResult<T> {
  const items = Array.isArray(response.data) ? response.data : [];
  const rawMeta = response.meta;
  const page = Math.max(1, rawMeta?.page ?? params.page ?? 1);
  const limit = Math.max(1, rawMeta?.limit ?? params.limit ?? 10);
  const totalItems = Math.max(0, rawMeta?.totalItems ?? items.length);
  const totalPages = Math.max(
    1,
    rawMeta?.totalPages ?? Math.ceil(totalItems / limit),
  );
  const hasNextPage = rawMeta?.hasNextPage ?? page < totalPages;
  const hasPrevPage = rawMeta?.hasPrevPage ?? page > 1;

  const meta: PaginationMeta = {
    page,
    limit,
    totalItems,
    totalPages,
    hasNextPage,
    hasPrevPage,
  };

  return { items, meta };
}

export class SupportService {
  private readonly repository: SupportRepository;

  constructor(repository: SupportRepository = supportRepository) {
    this.repository = repository;
  }

  async uploadSupportMedia(files: File[]): Promise<SupportRequestAttachment[]> {
    const response = await this.repository.uploadSupportMedia(files);
    return response.data ?? [];
  }

  async createRequest(
    payload: CreateSupportRequestPayload,
  ): Promise<SupportRequestDetail> {
    const response = await this.repository.createRequest(payload);
    return response.data;
  }

  async getClientRequests(
    params: ClientSupportRequestsQueryParams = {},
  ): Promise<PaginatedSupportResult<SupportRequestItem>> {
    const response = await this.repository.getClientRequests(params);
    return unwrapPaginatedSupportResponse(response, params);
  }

  async getClientRequestDetail(id: string): Promise<SupportRequestDetail> {
    const response = await this.repository.getClientRequestDetail(id);
    return response.data;
  }

  async getClientConversations(
    params: ClientSupportConversationsQueryParams = {},
  ): Promise<PaginatedSupportResult<SupportConversationSummary>> {
    const response = await this.repository.getClientConversations(params);
    return unwrapPaginatedSupportResponse(response, params);
  }

  async getClientConversationDetail(
    id: string,
  ): Promise<SupportConversationDetail> {
    const response = await this.repository.getClientConversationDetail(id);
    return response.data;
  }

  async getAdminPendingCount(): Promise<AdminSupportPendingCountResponse> {
    const response = await this.repository.getAdminPendingCount();
    return response.data;
  }

  async getAdminRequests(
    params: AdminSupportRequestsQueryParams = {},
  ): Promise<PaginatedSupportResult<SupportRequestItem>> {
    const response = await this.repository.getAdminRequests(params);
    return unwrapPaginatedSupportResponse(response, params);
  }

  async getAdminRequestDetail(id: string): Promise<SupportRequestDetail> {
    const response = await this.repository.getAdminRequestDetail(id);
    return response.data;
  }

  async acceptSupportRequest(id: string): Promise<SupportRequestDetail> {
    const response = await this.repository.acceptSupportRequest(id);
    return response.data;
  }

  async updateSupportRequestStatus(
    id: string,
    status: SupportRequestStatus,
    note?: string,
  ): Promise<SupportRequestDetail> {
    const response = await this.repository.updateSupportRequestStatus(
      id,
      status,
      note,
    );
    return response.data;
  }

  async searchAdmins(
    params: AdminSearchAdminsQueryParams = {},
  ): Promise<SupportUserSummary[]> {
    const response = await this.repository.searchAdmins(params);
    return Array.isArray(response.data) ? response.data : [];
  }

  async getAdminConversations(
    params: AdminSupportConversationsQueryParams = {},
  ): Promise<PaginatedSupportResult<SupportConversationSummary>> {
    const response = await this.repository.getAdminConversations(params);
    return unwrapPaginatedSupportResponse(response, params);
  }

  async lookupAdminDirectConversation(
    targetAdminId: string,
  ): Promise<SupportConversationDetail | null> {
    const response =
      await this.repository.lookupAdminDirectConversation(targetAdminId);
    return response.data ?? null;
  }

  async createOrGetAdminDirectConversation(
    payload: CreateAdminDirectConversationPayload,
  ): Promise<SupportConversationDetail> {
    const response = await this.repository.createOrGetAdminDirectConversation(
      payload,
    );
    return response.data;
  }

  async uploadAdminGroupAvatar(
    file: File,
  ): Promise<UploadAdminGroupAvatarResponse> {
    const response = await this.repository.uploadAdminGroupAvatar(file);
    return response.data;
  }

  async createAdminGroupConversation(
    payload: CreateAdminGroupConversationPayload,
  ): Promise<SupportConversationDetail> {
    const response = await this.repository.createAdminGroupConversation(
      payload,
    );
    return response.data;
  }

  async updateAdminGroupSubject(
    conversationId: string,
    subject: string,
    avatarUrl?: string | null,
  ): Promise<SupportConversationDetail> {
    const response = await this.repository.updateAdminGroupSubject(
      conversationId,
      subject,
      avatarUrl,
    );
    return response.data;
  }

  async transferAdminGroupOwner(
    conversationId: string,
    newOwnerId: string,
  ): Promise<SupportConversationDetail> {
    const response = await this.repository.transferAdminGroupOwner(
      conversationId,
      newOwnerId,
    );
    return response.data;
  }

  async leaveAdminGroupConversation(
    conversationId: string,
  ): Promise<LeaveAdminGroupResponse> {
    const response = await this.repository.leaveAdminGroupConversation(
      conversationId,
    );
    return response.data;
  }

  async dissolveAdminGroupConversation(
    conversationId: string,
  ): Promise<DissolveAdminGroupResponse> {
    const response = await this.repository.dissolveAdminGroupConversation(
      conversationId,
    );
    return response.data;
  }

  async getAdminConversationDetail(
    id: string,
  ): Promise<SupportConversationDetail> {
    const response = await this.repository.getAdminConversationDetail(id);
    return response.data;
  }

  async getAdminConversationMembers(
    id: string,
  ): Promise<SupportConversationMember[]> {
    const response = await this.repository.getAdminConversationMembers(id);
    return Array.isArray(response.data) ? response.data : [];
  }

  async addAdminCollaborator(
    conversationId: string,
    adminId: string,
  ): Promise<SupportConversationDetail> {
    const response = await this.repository.addAdminCollaborator(
      conversationId,
      adminId,
    );
    return response.data;
  }

  async removeAdminCollaborator(
    conversationId: string,
    adminId: string,
  ): Promise<SupportConversationDetail> {
    const response = await this.repository.removeAdminCollaborator(
      conversationId,
      adminId,
    );
    return response.data;
  }

  async initiatePostAppealOutreach(
    appealId: string,
  ): Promise<SupportConversationDetail> {
    const response = await this.repository.initiatePostAppealOutreach(appealId);
    return response.data;
  }
}

export const supportService = new SupportService();
