import type { PaginationMeta } from '@/core';
import { reportRepository, type IReportRepository } from '../repositories/report.repository';
import type {
  AccountAppeal,
  AccountAppealCredentials,
  AdminAccountAppeal,
  AdminAccountAppealsQueryParams,
  AdminReportCaseDetail,
  AdminReportsQueryParams,
  AdminReportPendingCount,
  AdminReportStatistics,
  CreateAccountAppealPayload,
  CreateReportPayload,
  MyReport,
  PaginatedAdminAccountAppeals,
  PaginatedAdminReportCases,
  ReportTargetType,
  PaginatedViolationWarnings,
  ResolveReportCasePayload,
  ViolationWarningsQueryParams,
} from '../types/report.types';

function fallbackMeta(page = 1, limit = 10): PaginationMeta {
  return {
    page,
    limit,
    totalItems: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  };
}

export class ReportService {
  private readonly repository: IReportRepository;

  constructor(repository: IReportRepository = reportRepository) {
    this.repository = repository;
  }

  async createReport(payload: CreateReportPayload): Promise<MyReport> {
    const response = await this.repository.createReport(payload);
    return response.data;
  }

  async getAdminCases(params: AdminReportsQueryParams = {}): Promise<PaginatedAdminReportCases> {
    const response = await this.repository.getAdminCases(params);
    return {
      items: Array.isArray(response.data) ? response.data : [],
      meta: response.meta ?? fallbackMeta(params.page, params.limit),
    };
  }

  async getAdminCaseDetail(
    targetType: ReportTargetType,
    targetId: string,
  ): Promise<AdminReportCaseDetail> {
    const response = await this.repository.getAdminCaseDetail(targetType, targetId);
    return response.data;
  }

  async resolveAdminCase(payload: ResolveReportCasePayload): Promise<AdminReportCaseDetail> {
    const response = await this.repository.resolveAdminCase(payload);
    return response.data;
  }

  async getAdminStatistics(): Promise<AdminReportStatistics> {
    const response = await this.repository.getAdminStatistics();
    return response.data;
  }

  async submitAccountAppeal(payload: CreateAccountAppealPayload): Promise<AccountAppeal> {
    const response = await this.repository.submitAccountAppeal(payload);
    return response.data;
  }

  async getLatestAccountAppeal(
    credentials: AccountAppealCredentials,
  ): Promise<AccountAppeal | null> {
    const response = await this.repository.getLatestAccountAppeal(credentials);
    return response.data ?? null;
  }

  async getAdminAccountAppeals(
    params: AdminAccountAppealsQueryParams = {},
  ): Promise<PaginatedAdminAccountAppeals> {
    const response = await this.repository.getAdminAccountAppeals(params);
    return {
      items: Array.isArray(response.data) ? response.data : [],
      meta: response.meta ?? fallbackMeta(params.page, params.limit),
    };
  }

  async approveAccountAppeal(id: string, note?: string): Promise<AdminAccountAppeal> {
    const response = await this.repository.approveAccountAppeal(id, note);
    return response.data;
  }

  async rejectAccountAppeal(id: string, note: string): Promise<AdminAccountAppeal> {
    const response = await this.repository.rejectAccountAppeal(id, note);
    return response.data;
  }

  async getAdminPendingCount(): Promise<AdminReportPendingCount> {
    const response = await this.repository.getAdminPendingCount();
    return normalizePendingCount(response.data);
  }

  async getViolationWarnings(
    params: ViolationWarningsQueryParams = {},
  ): Promise<PaginatedViolationWarnings> {
    const response = await this.repository.getViolationWarnings(params);
    return {
      items: Array.isArray(response.data) ? response.data : [],
      meta: response.meta ?? fallbackMeta(params.page, params.limit),
    };
  }

  async getViolationWarningUnreadCount(): Promise<number> {
    const response = await this.repository.getViolationWarningUnreadCount();
    return Number(response.data?.unreadCount) || 0;
  }

  async markViolationWarningRead(id: string): Promise<void> {
    await this.repository.markViolationWarningRead(id);
  }

  async markAllViolationWarningsRead(): Promise<number> {
    const response = await this.repository.markAllViolationWarningsRead();
    return Number(response.data?.updated) || 0;
  }
}

/** Chuẩn hóa payload đếm việc chờ (REST hoặc sự kiện realtime). */
export function normalizePendingCount(value: unknown): AdminReportPendingCount {
  const source = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const posts = Number(source.posts) || 0;
  const users = Number(source.users) || 0;
  const appeals = Number(source.appeals) || 0;
  return { posts, users, appeals, total: posts + users + appeals };
}

export const reportService = new ReportService();
