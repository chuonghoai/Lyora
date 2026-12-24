import {
  systemSettingsRepository,
  type ISystemSettingsRepository,
} from '../repositories/system-settings.repository';
import type {
  ContentLimits,
  ContentLimitSettings,
  SystemHealthAssessment,
  SystemHealthReport,
  UpdateContentLimitsPayload,
} from '../types/system-settings.types';

export class SystemSettingsService {
  private readonly repository: ISystemSettingsRepository;

  constructor(repository: ISystemSettingsRepository = systemSettingsRepository) {
    this.repository = repository;
  }

  async getContentLimits(): Promise<ContentLimits> {
    return (await this.repository.getContentLimits()).data;
  }

  async getContentLimitSettings(): Promise<ContentLimitSettings> {
    return (await this.repository.getContentLimitSettings()).data;
  }

  async updateContentLimitSettings(
    payload: UpdateContentLimitsPayload,
  ): Promise<ContentLimitSettings> {
    return (await this.repository.updateContentLimitSettings(payload)).data;
  }

  async getHealthReport(): Promise<SystemHealthReport> {
    return (await this.repository.getHealthReport()).data;
  }

  async assessHealth(): Promise<SystemHealthAssessment> {
    return (await this.repository.assessHealth()).data;
  }
}

export const systemSettingsService = new SystemSettingsService();
