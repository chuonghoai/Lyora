import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import {
  REDIS_KEYS,
  REDIS_TTL,
} from '../../../common/constants/redis-keys.constant';
import { RedisService } from '../../../redis/redis.service';
import {
  AiFeatureSetting,
  GLOBAL_AI_SETTINGS_SCOPE,
} from '../entities/ai-feature-setting.entity';
import type { PostModerationFailMode } from '../enums/ai-telemetry.enums';

export interface EffectiveAiSettings {
  aiChatEnabled: boolean;
  aiChatHistoryLimit: number;
  aiChatMaxOutputTokens: number;
  postSuggestionEnabled: boolean;
  postSuggestionDailyQuotaPerUser: number;
  postModerationEnabled: boolean;
  postModerationFailMode: PostModerationFailMode;
  postTaggingEnabled: boolean;
  postTaggingBatchSize: number;
  feedRankingEnabled: boolean;
  messageSummaryEnabled: boolean;
  updatedAt: string | null;
  updatedById: string | null;
  updatedByName: string | null;
  updatedByEmail: string | null;
  updatedNote: string | null;
}

export interface UpdateEffectiveAiSettingsInput {
  aiChatEnabled?: boolean;
  aiChatHistoryLimit?: number;
  aiChatMaxOutputTokens?: number;
  postSuggestionEnabled?: boolean;
  postSuggestionDailyQuotaPerUser?: number;
  postModerationEnabled?: boolean;
  postModerationFailMode?: PostModerationFailMode;
  postTaggingEnabled?: boolean;
  postTaggingBatchSize?: number;
  feedRankingEnabled?: boolean;
  messageSummaryEnabled?: boolean;
  updatedNote?: string | null;
}

function clampInt(
  value: number | undefined,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, Math.round(value)));
}

function normalizeFailMode(
  raw: string | undefined,
  fallback: PostModerationFailMode = 'FAIL_CLOSED',
): PostModerationFailMode {
  if (raw === 'FAIL_OPEN') return 'FAIL_OPEN';
  if (raw === 'FAIL_CLOSED') return 'FAIL_CLOSED';
  return fallback;
}

@Injectable()
export class AiRuntimeConfigService {
  private readonly logger = new Logger(AiRuntimeConfigService.name);

  constructor(
    @Optional()
    @InjectRepository(AiFeatureSetting)
    private readonly settingsRepository?: Repository<AiFeatureSetting>,
    @Optional()
    private readonly configService?: ConfigService,
    @Optional()
    private readonly redisService?: RedisService,
    @Optional()
    private readonly dataSource?: DataSource,
  ) {}

  getEnvDefaults(): EffectiveAiSettings {
    const rawFailMode = this.configService?.get<string>(
      'ai.postModerationFailMode',
      'FAIL_CLOSED',
    );
    return {
      aiChatEnabled: true,
      aiChatHistoryLimit: clampInt(
        this.configService?.get<number>('ai.chatHistoryLimit', 14),
        4,
        30,
        14,
      ),
      aiChatMaxOutputTokens: clampInt(
        this.configService?.get<number>('ai.chatMaxOutputTokens', 1536),
        512,
        4096,
        1536,
      ),
      postSuggestionEnabled: true,
      postSuggestionDailyQuotaPerUser: clampInt(
        this.configService?.get<number>('ai.dailyQuotaPerUser', 30),
        1,
        200,
        30,
      ),
      postModerationEnabled:
        this.configService?.get<boolean>('ai.postModerationEnabled', true) ??
        true,
      postModerationFailMode: normalizeFailMode(rawFailMode, 'FAIL_CLOSED'),
      postTaggingEnabled:
        this.configService?.get<boolean>('feed.topicTaggingEnabled', true) ??
        true,
      postTaggingBatchSize: clampInt(
        this.configService?.get<number>('feed.topicTaggingBatchSize', 20),
        5,
        50,
        20,
      ),
      feedRankingEnabled:
        this.configService?.get<boolean>('feed.rankingEnabled', true) ?? true,
      messageSummaryEnabled:
        this.configService?.get<boolean>('ai.messageSummaryEnabled', true) ??
        true,
      updatedAt: null,
      updatedById: null,
      updatedByName: null,
      updatedByEmail: null,
      updatedNote: null,
    };
  }

  async getEffectiveSettings(): Promise<EffectiveAiSettings> {
    if (this.redisService) {
      try {
        const cached = await this.redisService.get(
          REDIS_KEYS.aiRuntimeSettings(),
        );
        if (cached) {
          const parsed = JSON.parse(cached) as Partial<EffectiveAiSettings>;
          if (typeof parsed.aiChatEnabled === 'boolean') {
            return {
              ...this.getEnvDefaults(),
              ...parsed,
            };
          }
        }
      } catch (error) {
        this.logger.warn(
          `Không đọc được cache cấu hình AI: ${(error as Error).message}`,
        );
      }
    }

    if (!this.settingsRepository) {
      return this.getEnvDefaults();
    }

    try {
      const entity = await this.settingsRepository.findOne({
        where: { scope: GLOBAL_AI_SETTINGS_SCOPE, deletedAt: IsNull() },
        relations: ['updatedBy'],
      });

      const resolved = entity
        ? this.mapEntityToEffective(entity)
        : this.getEnvDefaults();

      await this.writeCache(resolved);
      return resolved;
    } catch (error) {
      this.logger.warn(
        `Không thể đọc bảng ai_feature_settings, dùng cấu hình mặc định: ${(error as Error).message}`,
      );
      return this.getEnvDefaults();
    }
  }

  async updateSettings(
    input: UpdateEffectiveAiSettingsInput,
    adminUserId: string,
  ): Promise<EffectiveAiSettings> {
    if (!this.settingsRepository) {
      return {
        ...this.getEnvDefaults(),
        ...input,
        updatedById: adminUserId,
        updatedAt: new Date().toISOString(),
        updatedNote: input.updatedNote?.trim() || null,
      };
    }

    const defaults = this.getEnvDefaults();

    const savedId = await (this.dataSource
      ? this.dataSource.transaction(async (manager) => {
          const repo = manager.getRepository(AiFeatureSetting);
          return this.upsertGlobalSettings(repo, defaults, input, adminUserId);
        })
      : this.upsertGlobalSettings(
          this.settingsRepository,
          defaults,
          input,
          adminUserId,
        ));

    const hydrated = await this.settingsRepository.findOne({
      where: { id: savedId },
      relations: ['updatedBy'],
    });

    const resolved = hydrated
      ? this.mapEntityToEffective(hydrated)
      : this.getEnvDefaults();

    await this.invalidateCache();
    await this.writeCache(resolved);

    return resolved;
  }

  async invalidateCache(): Promise<void> {
    if (!this.redisService) return;
    try {
      await this.redisService.del(REDIS_KEYS.aiRuntimeSettings());
    } catch (error) {
      this.logger.warn(
        `Không xóa được cache cấu hình AI: ${(error as Error).message}`,
      );
    }
  }

  private async upsertGlobalSettings(
    repo: Repository<AiFeatureSetting>,
    defaults: EffectiveAiSettings,
    input: UpdateEffectiveAiSettingsInput,
    adminUserId: string,
  ): Promise<string> {
    let entity = await repo.findOne({
      where: { scope: GLOBAL_AI_SETTINGS_SCOPE, deletedAt: IsNull() },
    });

    if (!entity) {
      entity = repo.create({
        scope: GLOBAL_AI_SETTINGS_SCOPE,
        aiChatEnabled: defaults.aiChatEnabled,
        aiChatHistoryLimit: defaults.aiChatHistoryLimit,
        aiChatMaxOutputTokens: defaults.aiChatMaxOutputTokens,
        postSuggestionEnabled: defaults.postSuggestionEnabled,
        postSuggestionDailyQuotaPerUser:
          defaults.postSuggestionDailyQuotaPerUser,
        postModerationEnabled: defaults.postModerationEnabled,
        postModerationFailMode: defaults.postModerationFailMode,
        postTaggingEnabled: defaults.postTaggingEnabled,
        postTaggingBatchSize: defaults.postTaggingBatchSize,
        feedRankingEnabled: defaults.feedRankingEnabled,
        messageSummaryEnabled: defaults.messageSummaryEnabled,
      });
    }

    if (typeof input.aiChatEnabled === 'boolean') {
      entity.aiChatEnabled = input.aiChatEnabled;
    }
    if (typeof input.aiChatHistoryLimit === 'number') {
      entity.aiChatHistoryLimit = clampInt(
        input.aiChatHistoryLimit,
        4,
        30,
        entity.aiChatHistoryLimit,
      );
    }
    if (typeof input.aiChatMaxOutputTokens === 'number') {
      entity.aiChatMaxOutputTokens = clampInt(
        input.aiChatMaxOutputTokens,
        512,
        4096,
        entity.aiChatMaxOutputTokens,
      );
    }
    if (typeof input.postSuggestionEnabled === 'boolean') {
      entity.postSuggestionEnabled = input.postSuggestionEnabled;
    }
    if (typeof input.postSuggestionDailyQuotaPerUser === 'number') {
      entity.postSuggestionDailyQuotaPerUser = clampInt(
        input.postSuggestionDailyQuotaPerUser,
        1,
        200,
        entity.postSuggestionDailyQuotaPerUser,
      );
    }
    if (typeof input.postModerationEnabled === 'boolean') {
      entity.postModerationEnabled = input.postModerationEnabled;
    }
    if (input.postModerationFailMode) {
      entity.postModerationFailMode = normalizeFailMode(
        input.postModerationFailMode,
        entity.postModerationFailMode,
      );
    }
    if (typeof input.postTaggingEnabled === 'boolean') {
      entity.postTaggingEnabled = input.postTaggingEnabled;
    }
    if (typeof input.postTaggingBatchSize === 'number') {
      entity.postTaggingBatchSize = clampInt(
        input.postTaggingBatchSize,
        5,
        50,
        entity.postTaggingBatchSize,
      );
    }
    if (typeof input.feedRankingEnabled === 'boolean') {
      entity.feedRankingEnabled = input.feedRankingEnabled;
    }
    if (typeof input.messageSummaryEnabled === 'boolean') {
      entity.messageSummaryEnabled = input.messageSummaryEnabled;
    }

    entity.updatedById = adminUserId;
    if (input.updatedNote !== undefined) {
      const trimmed = input.updatedNote?.trim() ?? '';
      entity.updatedNote = trimmed.length > 0 ? trimmed.slice(0, 300) : null;
    }

    const saved = await repo.save(entity);
    return saved.id;
  }

  private mapEntityToEffective(entity: AiFeatureSetting): EffectiveAiSettings {
    return {
      aiChatEnabled: Boolean(entity.aiChatEnabled),
      aiChatHistoryLimit: clampInt(entity.aiChatHistoryLimit, 4, 30, 14),
      aiChatMaxOutputTokens: clampInt(
        entity.aiChatMaxOutputTokens,
        512,
        4096,
        1536,
      ),
      postSuggestionEnabled: Boolean(entity.postSuggestionEnabled),
      postSuggestionDailyQuotaPerUser: clampInt(
        entity.postSuggestionDailyQuotaPerUser,
        1,
        200,
        30,
      ),
      postModerationEnabled: Boolean(entity.postModerationEnabled),
      postModerationFailMode: normalizeFailMode(
        entity.postModerationFailMode,
        'FAIL_CLOSED',
      ),
      postTaggingEnabled: Boolean(entity.postTaggingEnabled),
      postTaggingBatchSize: clampInt(entity.postTaggingBatchSize, 5, 50, 20),
      feedRankingEnabled: Boolean(entity.feedRankingEnabled),
      messageSummaryEnabled: Boolean(entity.messageSummaryEnabled ?? true),
      updatedAt: entity.updatedAt ? entity.updatedAt.toISOString() : null,
      updatedById: entity.updatedById ?? null,
      updatedByName: entity.updatedBy?.fullName ?? null,
      updatedByEmail: entity.updatedBy?.email ?? null,
      updatedNote: entity.updatedNote ?? null,
    };
  }

  private async writeCache(settings: EffectiveAiSettings): Promise<void> {
    if (!this.redisService) return;
    try {
      await this.redisService.set(
        REDIS_KEYS.aiRuntimeSettings(),
        JSON.stringify(settings),
        REDIS_TTL.AI_RUNTIME_SETTINGS_SECONDS,
      );
    } catch (error) {
      this.logger.warn(
        `Không ghi được cache cấu hình AI: ${(error as Error).message}`,
      );
    }
  }
}
