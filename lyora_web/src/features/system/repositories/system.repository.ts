import { apiClient, CORE_CONSTANTS, type ApiResponse } from '@/core';
import type { AdminPlatformActivity, HealthStatus } from '../types/system.types';

export interface ISystemRepository {
  checkHealth(): Promise<ApiResponse<HealthStatus>>;
  getPlatformActivity(date?: string): Promise<ApiResponse<AdminPlatformActivity>>;
}

export class SystemRepository implements ISystemRepository {
  async checkHealth(): Promise<ApiResponse<HealthStatus>> {
    return apiClient.get<ApiResponse<HealthStatus>, ApiResponse<HealthStatus>>(
      CORE_CONSTANTS.API_ENDPOINTS.HEALTH,
    );
  }

  async getPlatformActivity(
    date?: string,
  ): Promise<ApiResponse<AdminPlatformActivity>> {
    return apiClient.get<
      ApiResponse<AdminPlatformActivity>,
      ApiResponse<AdminPlatformActivity>
    >(CORE_CONSTANTS.API_ENDPOINTS.ADMIN_PLATFORM_ACTIVITY, {
      params: date ? { date } : undefined,
    });
  }
}

export const systemRepository = new SystemRepository();

