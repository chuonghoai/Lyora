import { apiClient, CORE_CONSTANTS, type ApiResponse } from '@/core';
import type {
  ContentLimits,
  ContentLimitSettings,
  SystemHealthAssessment,
  SystemHealthReport,
  UpdateContentLimitsPayload,
} from '../types/system-settings.types';

const ENDPOINTS = CORE_CONSTANTS.API_ENDPOINTS;

export interface ISystemSettingsRepository {
  getContentLimits(): Promise<ApiResponse<ContentLimits>>;
  getContentLimitSettings(): Promise<ApiResponse<ContentLimitSettings>>;
  updateContentLimitSettings(
    payload: UpdateContentLimitsPayload,
  ): Promise<ApiResponse<ContentLimitSettings>>;
  getHealthReport(): Promise<ApiResponse<SystemHealthReport>>;
  assessHealth(): Promise<ApiResponse<SystemHealthAssessment>>;
}

export class SystemSettingsRepository implements ISystemSettingsRepository {
  async getContentLimits(): Promise<ApiResponse<ContentLimits>> {
    return apiClient.get<ApiResponse<ContentLimits>, ApiResponse<ContentLimits>>(
      ENDPOINTS.SYSTEM_CONTENT_LIMITS,
    );
  }

  async getContentLimitSettings(): Promise<ApiResponse<ContentLimitSettings>> {
    return apiClient.get<
      ApiResponse<ContentLimitSettings>,
      ApiResponse<ContentLimitSettings>
    >(ENDPOINTS.ADMIN_SYSTEM_CONTENT_LIMITS);
  }

  async updateContentLimitSettings(
    payload: UpdateContentLimitsPayload,
  ): Promise<ApiResponse<ContentLimitSettings>> {
    return apiClient.patch<
      ApiResponse<ContentLimitSettings>,
      ApiResponse<ContentLimitSettings>
    >(ENDPOINTS.ADMIN_SYSTEM_CONTENT_LIMITS, payload);
  }

  async getHealthReport(): Promise<ApiResponse<SystemHealthReport>> {
    return apiClient.get<
      ApiResponse<SystemHealthReport>,
      ApiResponse<SystemHealthReport>
    >(ENDPOINTS.ADMIN_SYSTEM_HEALTH, { timeout: 40000 });
  }

  async assessHealth(): Promise<ApiResponse<SystemHealthAssessment>> {
    return apiClient.post<
      ApiResponse<SystemHealthAssessment>,
      ApiResponse<SystemHealthAssessment>
    >(`${ENDPOINTS.ADMIN_SYSTEM_HEALTH}/assess`, undefined, { timeout: 90000 });
  }
}

export const systemSettingsRepository = new SystemSettingsRepository();
