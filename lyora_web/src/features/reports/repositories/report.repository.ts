import { apiClient, CORE_CONSTANTS, type ApiResponse } from '@/core';
import type {
  AccountAppeal,
  AccountAppealCredentials,
  AdminAccountAppeal,
  AdminAccountAppealsQueryParams,
  AdminReportCase,
  AdminReportCaseDetail,
  AdminReportsQueryParams,
  AdminReportPendingCount,
  AdminReportStatistics,
  CreateAccountAppealPayload,
  CreateReportPayload,
  MyReport,
  ReportTargetType,
  ResolveReportCasePayload,
  ViolationWarning,
  ViolationWarningsQueryParams,
} from '../types/report.types';

function cleanParams<T extends object>(params: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== '' && value !== 'ALL',
    ),
  ) as Partial<T>;
}

export interface IReportRepository {
  createReport(payload: CreateReportPayload): Promise<ApiResponse<MyReport>>;
  getAdminCases(params: AdminReportsQueryParams): Promise<ApiResponse<AdminReportCase[]>>;
  getAdminCaseDetail(
    targetType: ReportTargetType,
    targetId: string,
  ): Promise<ApiResponse<AdminReportCaseDetail>>;
  resolveAdminCase(payload: ResolveReportCasePayload): Promise<ApiResponse<AdminReportCaseDetail>>;
  getAdminStatistics(): Promise<ApiResponse<AdminReportStatistics>>;
  submitAccountAppeal(payload: CreateAccountAppealPayload): Promise<ApiResponse<AccountAppeal>>;
  getLatestAccountAppeal(
    credentials: AccountAppealCredentials,
  ): Promise<ApiResponse<AccountAppeal | null>>;
  getAdminAccountAppeals(
    params: AdminAccountAppealsQueryParams,
  ): Promise<ApiResponse<AdminAccountAppeal[]>>;
  approveAccountAppeal(id: string, note?: string): Promise<ApiResponse<AdminAccountAppeal>>;
  rejectAccountAppeal(id: string, note: string): Promise<ApiResponse<AdminAccountAppeal>>;
  getAdminPendingCount(): Promise<ApiResponse<AdminReportPendingCount>>;
  getViolationWarnings(
    params: ViolationWarningsQueryParams,
  ): Promise<ApiResponse<ViolationWarning[]>>;
  getViolationWarningUnreadCount(): Promise<ApiResponse<{ unreadCount: number }>>;
  markViolationWarningRead(id: string): Promise<ApiResponse<{ id: string; isRead: true }>>;
  markAllViolationWarningsRead(): Promise<ApiResponse<{ updated: number }>>;
}

export class ReportRepository implements IReportRepository {
  async createReport(payload: CreateReportPayload): Promise<ApiResponse<MyReport>> {
    return apiClient.post<ApiResponse<MyReport>, ApiResponse<MyReport>>(
      CORE_CONSTANTS.API_ENDPOINTS.REPORTS,
      {
        targetType: payload.targetType,
        targetId: payload.targetId,
        reason: payload.reason,
        ...(payload.description?.trim() ? { description: payload.description.trim() } : {}),
      },
    );
  }

  async getAdminCases(params: AdminReportsQueryParams): Promise<ApiResponse<AdminReportCase[]>> {
    return apiClient.get<ApiResponse<AdminReportCase[]>, ApiResponse<AdminReportCase[]>>(
      CORE_CONSTANTS.API_ENDPOINTS.ADMIN_REPORTS,
      // status=ALL phải gửi lên (mặc định backend là PENDING), các bộ lọc khác bỏ qua nếu là ALL.
      { params: { ...cleanParams(params), status: params.status ?? 'PENDING' } },
    );
  }

  async getAdminCaseDetail(
    targetType: ReportTargetType,
    targetId: string,
  ): Promise<ApiResponse<AdminReportCaseDetail>> {
    return apiClient.get<ApiResponse<AdminReportCaseDetail>, ApiResponse<AdminReportCaseDetail>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_REPORTS}/case`,
      { params: { targetType, targetId } },
    );
  }

  async resolveAdminCase(
    payload: ResolveReportCasePayload,
  ): Promise<ApiResponse<AdminReportCaseDetail>> {
    return apiClient.patch<ApiResponse<AdminReportCaseDetail>, ApiResponse<AdminReportCaseDetail>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_REPORTS}/case/resolve`,
      {
        targetType: payload.targetType,
        targetId: payload.targetId,
        action: payload.action,
        ...(payload.note?.trim() ? { note: payload.note.trim() } : {}),
        ...(payload.lockOwner ? { lockOwner: true } : {}),
      },
    );
  }

  async getAdminStatistics(): Promise<ApiResponse<AdminReportStatistics>> {
    return apiClient.get<ApiResponse<AdminReportStatistics>, ApiResponse<AdminReportStatistics>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_REPORTS}/statistics`,
    );
  }

  async submitAccountAppeal(
    payload: CreateAccountAppealPayload,
  ): Promise<ApiResponse<AccountAppeal>> {
    return apiClient.post<ApiResponse<AccountAppeal>, ApiResponse<AccountAppeal>>(
      CORE_CONSTANTS.API_ENDPOINTS.ACCOUNT_APPEALS,
      payload,
    );
  }

  async getLatestAccountAppeal(
    credentials: AccountAppealCredentials,
  ): Promise<ApiResponse<AccountAppeal | null>> {
    return apiClient.post<ApiResponse<AccountAppeal | null>, ApiResponse<AccountAppeal | null>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.ACCOUNT_APPEALS}/latest`,
      credentials,
    );
  }

  async getAdminAccountAppeals(
    params: AdminAccountAppealsQueryParams,
  ): Promise<ApiResponse<AdminAccountAppeal[]>> {
    return apiClient.get<ApiResponse<AdminAccountAppeal[]>, ApiResponse<AdminAccountAppeal[]>>(
      CORE_CONSTANTS.API_ENDPOINTS.ADMIN_ACCOUNT_APPEALS,
      { params: { ...cleanParams(params), status: params.status ?? 'PENDING' } },
    );
  }

  async approveAccountAppeal(id: string, note?: string): Promise<ApiResponse<AdminAccountAppeal>> {
    return apiClient.patch<ApiResponse<AdminAccountAppeal>, ApiResponse<AdminAccountAppeal>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_ACCOUNT_APPEALS}/${encodeURIComponent(id)}/approve`,
      note?.trim() ? { note: note.trim() } : {},
    );
  }

  async rejectAccountAppeal(id: string, note: string): Promise<ApiResponse<AdminAccountAppeal>> {
    return apiClient.patch<ApiResponse<AdminAccountAppeal>, ApiResponse<AdminAccountAppeal>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_ACCOUNT_APPEALS}/${encodeURIComponent(id)}/reject`,
      { note: note.trim() },
    );
  }

  async getAdminPendingCount(): Promise<ApiResponse<AdminReportPendingCount>> {
    return apiClient.get<ApiResponse<AdminReportPendingCount>, ApiResponse<AdminReportPendingCount>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.ADMIN_REPORTS}/pending-count`,
    );
  }

  async getViolationWarnings(
    params: ViolationWarningsQueryParams,
  ): Promise<ApiResponse<ViolationWarning[]>> {
    return apiClient.get<ApiResponse<ViolationWarning[]>, ApiResponse<ViolationWarning[]>>(
      CORE_CONSTANTS.API_ENDPOINTS.VIOLATION_WARNINGS,
      { params: cleanParams(params) },
    );
  }

  async getViolationWarningUnreadCount(): Promise<ApiResponse<{ unreadCount: number }>> {
    return apiClient.get<ApiResponse<{ unreadCount: number }>, ApiResponse<{ unreadCount: number }>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.VIOLATION_WARNINGS}/unread-count`,
    );
  }

  async markViolationWarningRead(id: string): Promise<ApiResponse<{ id: string; isRead: true }>> {
    return apiClient.patch<
      ApiResponse<{ id: string; isRead: true }>,
      ApiResponse<{ id: string; isRead: true }>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.VIOLATION_WARNINGS}/${encodeURIComponent(id)}/read`);
  }

  async markAllViolationWarningsRead(): Promise<ApiResponse<{ updated: number }>> {
    return apiClient.patch<ApiResponse<{ updated: number }>, ApiResponse<{ updated: number }>>(
      `${CORE_CONSTANTS.API_ENDPOINTS.VIOLATION_WARNINGS}/read-all`,
    );
  }
}

export const reportRepository = new ReportRepository();
