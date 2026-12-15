import { systemRepository, type ISystemRepository } from '../repositories/system.repository';
import type { AdminPlatformActivity, HealthStatus } from '../types/system.types';

export interface ISystemService {
  getHealthStatus(): Promise<HealthStatus>;
  getPlatformActivity(date?: string): Promise<AdminPlatformActivity>;
}

export class SystemService implements ISystemService {
  private repository: ISystemRepository;

  constructor(repository: ISystemRepository = systemRepository) {
    this.repository = repository;
  }

  async getHealthStatus(): Promise<HealthStatus> {
    const response = await this.repository.checkHealth();
    return response.data;
  }

  async getPlatformActivity(date?: string): Promise<AdminPlatformActivity> {
    const cleanDate = date?.trim() || undefined;
    const response = await this.repository.getPlatformActivity(cleanDate);
    return response.data;
  }
}

export const systemService = new SystemService();
