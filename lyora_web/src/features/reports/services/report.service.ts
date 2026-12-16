import type { PaginationMeta } from '@/core';
import { reportRepository, type IReportRepository } from '../repositories/report.repository';
import type {
  AccountAppeal,
  AccountAppealCredentials,
  AdminAccountAppeal,
  AdminAccountAppealsQueryParams,
  AdminReportCaseDetail,
  AdminReportsQueryParams,
  AdminReportStatistics,
  CreateAccountAppealPayload,
  CreateReportPayload,
  MyReport,
  PaginatedAdminAccountAppeals,
  PaginatedAdminReportCases,
  ReportTargetType,
  ResolveReportCasePayload,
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
}

export const reportService = new ReportService();
