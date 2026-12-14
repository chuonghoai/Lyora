import {
  adminAiRepository,
  type IAdminAiRepository,
} from '../repositories/admin-ai.repository';
import type {
  AdminAiAnalytics,
  AdminAiCsvExportResult,
  AdminAiExportType,
  AdminAiFeatureFilter,
  AdminAiHealthCheckResult,
  AdminAiLogsQueryParams,
  AdminAiOverview,
  AdminAiRange,
  AdminAiReportSummary,
  AdminAiSettingsResponse,
  AdminAiTaggingRetryResult,
  AdminAiTaggingRunResult,
  PaginatedAdminAiLogs,
  UpdateAiSettingsPayload,
} from '../types/admin-ai.types';

export function downloadUtf8CsvFile(
  filename: string,
  csvContent: string,
): void {
  const bomContent = `\uFEFF${csvContent}`;
  const blob = new Blob([bomContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export class AdminAiService {
  private readonly repository: IAdminAiRepository;

  constructor(repository: IAdminAiRepository = adminAiRepository) {
    this.repository = repository;
  }

  async getOverview(range: AdminAiRange): Promise<AdminAiOverview> {
    const res = await this.repository.getOverview(range);
    return res.data;
  }

  async getAnalytics(params: {
    range: AdminAiRange;
    feature?: AdminAiFeatureFilter;
  }): Promise<AdminAiAnalytics> {
    const res = await this.repository.getAnalytics(params);
    return res.data;
  }

  async getSettings(): Promise<AdminAiSettingsResponse> {
    const res = await this.repository.getSettings();
    return res.data;
  }

  async updateSettings(
    payload: UpdateAiSettingsPayload,
  ): Promise<AdminAiSettingsResponse> {
    const res = await this.repository.updateSettings(payload);
    return res.data;
  }

  async runHealthCheck(): Promise<AdminAiHealthCheckResult> {
    const res = await this.repository.runHealthCheck();
    return res.data;
  }

  async runTaggingNow(): Promise<AdminAiTaggingRunResult> {
    const res = await this.repository.runTaggingNow();
    return res.data;
  }

  async retryFailedTagging(): Promise<AdminAiTaggingRetryResult> {
    const res = await this.repository.retryFailedTagging();
    return res.data;
  }

  async getLogs(params: AdminAiLogsQueryParams): Promise<PaginatedAdminAiLogs> {
    const res = await this.repository.getLogs(params);
    const items = Array.isArray(res.data) ? res.data : [];
    const fallbackPage = params.page ?? 1;
    const fallbackLimit = params.limit ?? 15;
    return {
      items,
      meta: res.meta ?? {
        page: fallbackPage,
        limit: fallbackLimit,
        totalItems: items.length,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false,
      },
    };
  }

  async getReportSummary(params: {
    range: AdminAiRange;
    feature?: AdminAiFeatureFilter;
  }): Promise<AdminAiReportSummary> {
    const res = await this.repository.getReportSummary(params);
    return res.data;
  }

  async exportReportCsv(params: {
    range: AdminAiRange;
    feature?: AdminAiFeatureFilter;
    type: AdminAiExportType;
  }): Promise<AdminAiCsvExportResult> {
    const res = await this.repository.exportReportCsv(params);
    const payload = res.data;
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      downloadUtf8CsvFile(payload.filename, payload.csvContent);
    }
    return payload;
  }
}

export const adminAiService = new AdminAiService();
