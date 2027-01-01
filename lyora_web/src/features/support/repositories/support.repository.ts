import {
  apiClient,
  CORE_CONSTANTS,
  type ApiResponse,
  type PaginationMeta,
} from '@/core';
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

export type PaginatedSupportApiResponse<T> = Omit<ApiResponse<T[]>, 'meta'> & {
  meta?: PaginationMeta | null;
};

function cleanParams<T extends object>(params: T): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, rawValue] of Object.entries(params)) {
    if (rawValue === undefined || rawValue === null) continue;
    if (typeof rawValue === 'string') {
      const trimmed = rawValue.trim();
      if (!trimmed || trimmed === 'ALL') continue;
      result[key] = trimmed;
      continue;
    }
    result[key] = rawValue;
  }
  return result;
}

export class SupportRepository {
  uploadSupportMedia(
    files: File[],
  ): Promise<ApiResponse<SupportRequestAttachment[]>> {
    const formData = new FormData();
    for (const file of files) {
      formData.append('files', file);
    }
    return apiClient.post<
      ApiResponse<SupportRequestAttachment[]>,
      ApiResponse<SupportRequestAttachment[]>
    >('/support/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    });
  }

  createRequest(
    payload: CreateSupportRequestPayload,
  ): Promise<ApiResponse<SupportRequestDetail>> {
    return apiClient.post<
      ApiResponse<SupportRequestDetail>,
      ApiResponse<SupportRequestDetail>
    >(CORE_CONSTANTS.API_ENDPOINTS.SUPPORT_REQUESTS, payload);
  }

  getClientRequests(
    params: ClientSupportRequestsQueryParams = {},
  ): Promise<PaginatedSupportApiResponse<SupportRequestItem>> {
    return apiClient.get<
      PaginatedSupportApiResponse<SupportRequestItem>,
      PaginatedSupportApiResponse<SupportRequestItem>
    >(CORE_CONSTANTS.API_ENDPOINTS.SUPPORT_REQUESTS, {
      params: cleanParams(params),
    });
  }

  getClientRequestDetail(id: string): Promise<ApiResponse<SupportRequestDetail>> {
    return apiClient.get<
      ApiResponse<SupportRequestDetail>,
      ApiResponse<SupportRequestDetail>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.SUPPORT_REQUESTS}/${encodeURIComponent(id)}`);
  }

  getClientConversations(
    params: ClientSupportConversationsQueryParams = {},
  ): Promise<PaginatedSupportApiResponse<SupportConversationSummary>> {
    return apiClient.get<
      PaginatedSupportApiResponse<SupportConversationSummary>,
      PaginatedSupportApiResponse<SupportConversationSummary>
    >(CORE_CONSTANTS.API_ENDPOINTS.SUPPORT_CONVERSATIONS, {
      params: cleanParams(params),
    });
  }

  getClientConversationDetail(
    id: string,
  ): Promise<ApiResponse<SupportConversationDetail>> {
    return apiClient.get<
      ApiResponse<SupportConversationDetail>,
      ApiResponse<SupportConversationDetail>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.SUPPORT_CONVERSATIONS}/${encodeURIComponent(id)}`,
    );
  }

  getAdminPendingCount(): Promise<ApiResponse<AdminSupportPendingCountResponse>> {
    return apiClient.get<
      ApiResponse<AdminSupportPendingCountResponse>,
      ApiResponse<AdminSupportPendingCountResponse>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_SUPPORT_REQUESTS}/pending-count`);
  }

  getAdminRequests(
    params: AdminSupportRequestsQueryParams = {},
  ): Promise<PaginatedSupportApiResponse<SupportRequestItem>> {
    return apiClient.get<
      PaginatedSupportApiResponse<SupportRequestItem>,
      PaginatedSupportApiResponse<SupportRequestItem>
    >(CORE_CONSTANTS.API_ENDPOINTS.ADMIN_SUPPORT_REQUESTS, {
      params: cleanParams(params),
    });
  }

  getAdminRequestDetail(id: string): Promise<ApiResponse<SupportRequestDetail>> {
    return apiClient.get<
      ApiResponse<SupportRequestDetail>,
      ApiResponse<SupportRequestDetail>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_SUPPORT_REQUESTS}/${encodeURIComponent(id)}`,
    );
  }

  acceptSupportRequest(id: string): Promise<ApiResponse<SupportRequestDetail>> {
    return apiClient.post<
      ApiResponse<SupportRequestDetail>,
      ApiResponse<SupportRequestDetail>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_SUPPORT_REQUESTS}/${encodeURIComponent(id)}/accept`,
    );
  }

  updateSupportRequestStatus(
    id: string,
    status: SupportRequestStatus,
    note?: string,
  ): Promise<ApiResponse<SupportRequestDetail>> {
    const trimmedNote = note?.trim();
    return apiClient.patch<
      ApiResponse<SupportRequestDetail>,
      ApiResponse<SupportRequestDetail>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_SUPPORT_REQUESTS}/${encodeURIComponent(id)}/status`,
      trimmedNote ? { status, note: trimmedNote } : { status },
    );
  }

  searchAdmins(
    params: AdminSearchAdminsQueryParams = {},
  ): Promise<ApiResponse<SupportUserSummary[]>> {
    return apiClient.get<
      ApiResponse<SupportUserSummary[]>,
      ApiResponse<SupportUserSummary[]>
    >(CORE_CONSTANTS.API_ENDPOINTS.ADMIN_SUPPORT_ADMINS, {
      params: cleanParams(params),
    });
  }

  getAdminConversations(
    params: AdminSupportConversationsQueryParams = {},
  ): Promise<PaginatedSupportApiResponse<SupportConversationSummary>> {
    return apiClient.get<
      PaginatedSupportApiResponse<SupportConversationSummary>,
      PaginatedSupportApiResponse<SupportConversationSummary>
    >(CORE_CONSTANTS.API_ENDPOINTS.ADMIN_SUPPORT_CONVERSATIONS, {
      params: cleanParams(params),
    });
  }

  lookupAdminDirectConversation(
    targetAdminId: string,
  ): Promise<ApiResponse<SupportConversationDetail | null>> {
    return apiClient.get<
      ApiResponse<SupportConversationDetail | null>,
      ApiResponse<SupportConversationDetail | null>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_SUPPORT_CONVERSATIONS}/admin-direct/${encodeURIComponent(targetAdminId)}`,
    );
  }

  createOrGetAdminDirectConversation(
    payload: CreateAdminDirectConversationPayload,
  ): Promise<ApiResponse<SupportConversationDetail>> {
    return apiClient.post<
      ApiResponse<SupportConversationDetail>,
      ApiResponse<SupportConversationDetail>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_SUPPORT_CONVERSATIONS}/admin-direct`,
      payload,
    );
  }

  uploadAdminGroupAvatar(
    file: File,
  ): Promise<ApiResponse<UploadAdminGroupAvatarResponse>> {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient.post<
      ApiResponse<UploadAdminGroupAvatarResponse>,
      ApiResponse<UploadAdminGroupAvatarResponse>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_SUPPORT_CONVERSATIONS}/group-avatar`,
      formData,
      { headers: { 'Content-Type': undefined } },
    );
  }

  createAdminGroupConversation(
    payload: CreateAdminGroupConversationPayload,
  ): Promise<ApiResponse<SupportConversationDetail>> {
    return apiClient.post<
      ApiResponse<SupportConversationDetail>,
      ApiResponse<SupportConversationDetail>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_SUPPORT_CONVERSATIONS}/admin-group`,
      payload,
    );
  }

  updateAdminGroupSubject(
    conversationId: string,
    subject: string,
    avatarUrl?: string | null,
  ): Promise<ApiResponse<SupportConversationDetail>> {
    const payload =
      avatarUrl !== undefined ? { subject, avatarUrl } : { subject };
    return apiClient.patch<
      ApiResponse<SupportConversationDetail>,
      ApiResponse<SupportConversationDetail>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_SUPPORT_CONVERSATIONS}/${encodeURIComponent(conversationId)}/subject`,
      payload,
    );
  }

  transferAdminGroupOwner(
    conversationId: string,
    newOwnerId: string,
  ): Promise<ApiResponse<SupportConversationDetail>> {
    return apiClient.post<
      ApiResponse<SupportConversationDetail>,
      ApiResponse<SupportConversationDetail>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_SUPPORT_CONVERSATIONS}/${encodeURIComponent(conversationId)}/transfer-owner`,
      { newOwnerId },
    );
  }

  leaveAdminGroupConversation(
    conversationId: string,
  ): Promise<ApiResponse<LeaveAdminGroupResponse>> {
    return apiClient.post<
      ApiResponse<LeaveAdminGroupResponse>,
      ApiResponse<LeaveAdminGroupResponse>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_SUPPORT_CONVERSATIONS}/${encodeURIComponent(conversationId)}/leave`,
    );
  }

  dissolveAdminGroupConversation(
    conversationId: string,
  ): Promise<ApiResponse<DissolveAdminGroupResponse>> {
    return apiClient.delete<
      ApiResponse<DissolveAdminGroupResponse>,
      ApiResponse<DissolveAdminGroupResponse>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_SUPPORT_CONVERSATIONS}/${encodeURIComponent(conversationId)}`,
    );
  }

  getAdminConversationDetail(
    id: string,
  ): Promise<ApiResponse<SupportConversationDetail>> {
    return apiClient.get<
      ApiResponse<SupportConversationDetail>,
      ApiResponse<SupportConversationDetail>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_SUPPORT_CONVERSATIONS}/${encodeURIComponent(id)}`,
    );
  }

  getAdminConversationMembers(
    id: string,
  ): Promise<ApiResponse<SupportConversationMember[]>> {
    return apiClient.get<
      ApiResponse<SupportConversationMember[]>,
      ApiResponse<SupportConversationMember[]>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_SUPPORT_CONVERSATIONS}/${encodeURIComponent(id)}/members`,
    );
  }

  addAdminCollaborator(
    conversationId: string,
    adminId: string,
  ): Promise<ApiResponse<SupportConversationDetail>> {
    return apiClient.post<
      ApiResponse<SupportConversationDetail>,
      ApiResponse<SupportConversationDetail>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_SUPPORT_CONVERSATIONS}/${encodeURIComponent(conversationId)}/members`,
      { adminId },
    );
  }

  removeAdminCollaborator(
    conversationId: string,
    adminId: string,
  ): Promise<ApiResponse<SupportConversationDetail>> {
    return apiClient.delete<
      ApiResponse<SupportConversationDetail>,
      ApiResponse<SupportConversationDetail>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_SUPPORT_CONVERSATIONS}/${encodeURIComponent(conversationId)}/members/${encodeURIComponent(adminId)}`,
    );
  }

  initiatePostAppealOutreach(
    appealId: string,
  ): Promise<ApiResponse<SupportConversationDetail>> {
    return apiClient.post<
      ApiResponse<SupportConversationDetail>,
      ApiResponse<SupportConversationDetail>
    >(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_SUPPORT_OUTREACH_APPEALS}/${encodeURIComponent(appealId)}`,
    );
  }
}

export const supportRepository = new SupportRepository();
