import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiUsageLog } from '../entities/ai-usage-log.entity';
import {
  AiActorRole,
  AiFeatureType,
  AiUsageStatus,
} from '../enums/ai-telemetry.enums';
import type { AiTokenUsage } from '../interfaces/ai-provider.interface';

export interface RecordAiUsageInput {
  feature: AiFeatureType;
  status: AiUsageStatus;
  errorCode?: string | null;
  provider?: string;
  modelName?: string | null;
  isFallback?: boolean;
  latencyMs?: number | null;
  usage?: AiTokenUsage | null;
  userId?: string | null;
  actorRole?: AiActorRole | null;
  metadata?: Record<string, unknown>;
}

function toSafeNonNegInt(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return null;
  }
  return Math.round(value);
}

/**
 * Ghi nhận nhật ký kỹ thuật gọi AI không chặn luồng nghiệp vụ chính.
 * Tuyệt đối không lưu nội dung prompt/tin nhắn/bài viết người dùng.
 */
@Injectable()
export class AiUsageRecorderService {
  private readonly logger = new Logger(AiUsageRecorderService.name);

  constructor(
    @Optional()
    @InjectRepository(AiUsageLog)
    private readonly usageLogRepository?: Repository<AiUsageLog>,
  ) {}

  async record(input: RecordAiUsageInput): Promise<void> {
    if (!this.usageLogRepository) {
      return;
    }

    try {
      const entity = this.usageLogRepository.create({
        feature: input.feature,
        status: input.status,
        errorCode: input.errorCode?.trim().slice(0, 48) || null,
        provider: (input.provider?.trim() || 'gemini').slice(0, 32),
        modelName: input.modelName?.trim().slice(0, 80) || null,
        isFallback: Boolean(input.isFallback),
        latencyMs: toSafeNonNegInt(input.latencyMs),
        promptTokens: toSafeNonNegInt(input.usage?.promptTokens),
        outputTokens: toSafeNonNegInt(input.usage?.outputTokens),
        totalTokens: toSafeNonNegInt(input.usage?.totalTokens),
        userId: input.userId ?? null,
        actorRole: input.actorRole ?? null,
        metadata: input.metadata ?? {},
      });

      await this.usageLogRepository.save(entity);
    } catch (error) {
      this.logger.warn(
        `Không thể ghi ai_usage_logs (feature=${input.feature}): ${(error as Error).message}`,
      );
    }
  }
}
