import { apiClient, CORE_CONSTANTS, type ApiResponse } from '@/core';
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
  AdminAiUsageLogItem,
  UpdateAiSettingsPayload,
} from '../types/admin-ai.types';

const BASE = CORE_CONSTANTS.API_ENDPOINTS.ADMIN_AI;

export interface IAdminAiRepository {
  getOverview(range: AdminAiRange): Promise<ApiResponse<AdminAiOverview>>;
  getAnalytics(params: {
    range: AdminAiRange;
    feature?: AdminAiFeatureFilter;
  }): Promise<ApiResponse<AdminAiAnalytics>>;
  getSettings(): Promise<ApiResponse<AdminAiSettingsResponse>>;
  updateSettings(
    payload: UpdateAiSettingsPayload,
  ): Promise<ApiResponse<AdminAiSettingsResponse>>;
  runHealthCheck(): Promise<ApiResponse<AdminAiHealthCheckResult>>;
  runTaggingNow(): Promise<ApiResponse<AdminAiTaggingRunResult>>;
  retryFailedTagging(): Promise<ApiResponse<AdminAiTaggingRetryResult>>;
  getLogs(
    params: AdminAiLogsQueryParams,
  ): Promise<ApiResponse<AdminAiUsageLogItem[]>>;
  getReportSummary(params: {
    range: AdminAiRange;
    feature?: AdminAiFeatureFilter;
  }): Promise<ApiResponse<AdminAiReportSummary>>;
  exportReportCsv(params: {
    range: AdminAiRange;
    feature?: AdminAiFeatureFilter;
    type: AdminAiExportType;
  }): Promise<ApiResponse<AdminAiCsvExportResult>>;
}

export class AdminAiRepository implements IAdminAiRepository {
  async getOverview(range: AdminAiRange): Promise<ApiResponse<AdminAiOverview>> {
    return apiClient.get<ApiResponse<AdminAiOverview>, ApiResponse<AdminAiOverview>>(
      `${BASE}/overview`,
      { params: { range } },
    );
  }

  async getAnalytics(params: {
    range: AdminAiRange;
    feature?: AdminAiFeatureFilter;
  }): Promise<ApiResponse<AdminAiAnalytics>> {
    return apiClient.get<
      ApiResponse<AdminAiAnalytics>,
      ApiResponse<AdminAiAnalytics>
    >(`${BASE}/analytics`, { params });
  }

  async getSettings(): Promise<ApiResponse<AdminAiSettingsResponse>> {
    return apiClient.get<
      ApiResponse<AdminAiSettingsResponse>,
      ApiResponse<AdminAiSettingsResponse>
    >(`${BASE}/settings`);
  }

  async updateSettings(
    payload: UpdateAiSettingsPayload,
  ): Promise<ApiResponse<AdminAiSettingsResponse>> {
    return apiClient.patch<
      ApiResponse<AdminAiSettingsResponse>,
      ApiResponse<AdminAiSettingsResponse>
    >(`${BASE}/settings`, payload);
  }

  async runHealthCheck(): Promise<ApiResponse<AdminAiHealthCheckResult>> {
    return apiClient.post<
      ApiResponse<AdminAiHealthCheckResult>,
      ApiResponse<AdminAiHealthCheckResult>
    >(`${BASE}/health-check`, undefined, { timeout: 25000 });
  }

  async runTaggingNow(): Promise<ApiResponse<AdminAiTaggingRunResult>> {
    return apiClient.post<
      ApiResponse<AdminAiTaggingRunResult>,
      ApiResponse<AdminAiTaggingRunResult>
    >(`${BASE}/tagging/run-now`, undefined, { timeout: 45000 });
  }

  async retryFailedTagging(): Promise<ApiResponse<AdminAiTaggingRetryResult>> {
    return apiClient.post<
      ApiResponse<AdminAiTaggingRetryResult>,
      ApiResponse<AdminAiTaggingRetryResult>
    >(`${BASE}/tagging/retry-failed`);
  }

  async getLogs(
    params: AdminAiLogsQueryParams,
  ): Promise<ApiResponse<AdminAiUsageLogItem[]>> {
    return apiClient.get<
      ApiResponse<AdminAiUsageLogItem[]>,
      ApiResponse<AdminAiUsageLogItem[]>
    >(`${BASE}/logs`, { params });
  }

  async getReportSummary(params: {
    range: AdminAiRange;
    feature?: AdminAiFeatureFilter;
  }): Promise<ApiResponse<AdminAiReportSummary>> {
    return apiClient.get<
      ApiResponse<AdminAiReportSummary>,
      ApiResponse<AdminAiReportSummary>
    >(`${BASE}/reports/summary`, { params });
  }

  async exportReportCsv(params: {
    range: AdminAiRange;
    feature?: AdminAiFeatureFilter;
    type: AdminAiExportType;
  }): Promise<ApiResponse<AdminAiCsvExportResult>> {
    return apiClient.get<
      ApiResponse<AdminAiCsvExportResult>,
      ApiResponse<AdminAiCsvExportResult>
    >(`${BASE}/reports/export`, { params });
  }
}

export const adminAiRepository = new AdminAiRepository();
