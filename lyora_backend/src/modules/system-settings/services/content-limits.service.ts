import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import {
  REDIS_KEYS,
  REDIS_TTL,
} from '../../../common/constants/redis-keys.constant';
import { RedisService } from '../../../redis/redis.service';
import type { UpdateContentLimitsDto } from '../dto/update-content-limits.dto';
import {
  ContentLimitSetting,
  GLOBAL_CONTENT_LIMIT_SCOPE,
} from '../entities/content-limit-setting.entity';
import type {
  ContentLimits,
  ContentLimitSettingsResponse,
  ContentLimitValues,
} from '../interfaces/content-limits.interface';
import {
  CONTENT_LIMIT_KEYS,
  getContentLimits,
  getDefaultContentLimitValues,
  setContentLimits,
  toEffectiveContentLimits,
} from '../utils/content-limits.util';

const SNAPSHOT_REFRESH_MS = 30_000;

@Injectable()
export class ContentLimitsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ContentLimitsService.name);
  private refreshTimer: NodeJS.Timeout | null = null;

  constructor(
    @InjectRepository(ContentLimitSetting)
    private readonly settingsRepository: Repository<ContentLimitSetting>,
    private readonly redisService: RedisService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.refreshSnapshot();
    // Đồng bộ khi backend chạy nhiều tiến trình: tiến trình khác lưu thì tiến trình này cũng nhận.
    this.refreshTimer = setInterval(() => {
      void this.refreshSnapshot();
    }, SNAPSHOT_REFRESH_MS);
    this.refreshTimer.unref();
  }

  onModuleDestroy(): void {
    if (this.refreshTimer) clearInterval(this.refreshTimer);
  }

  async getEffectiveLimits(): Promise<ContentLimits> {
    await this.refreshSnapshot();
    return getContentLimits();
  }

  async getSettings(): Promise<ContentLimitSettingsResponse> {
    return this.toResponse(await this.findGlobal());
  }

  async updateSettings(
    dto: UpdateContentLimitsDto,
    adminUserId: string,
  ): Promise<ContentLimitSettingsResponse> {
    const entity =
      (await this.findGlobal()) ??
      this.settingsRepository.create({
        scope: GLOBAL_CONTENT_LIMIT_SCOPE,
        isUnlimited: false,
        ...getDefaultContentLimitValues(),
      });

    if (dto.isUnlimited !== undefined) entity.isUnlimited = dto.isUnlimited;
    for (const key of CONTENT_LIMIT_KEYS) {
      const value = dto[key];
      if (value !== undefined) entity[key] = value;
    }
    entity.updatedById = adminUserId;
    // Bỏ quan hệ đã nạp để TypeORM ghi theo updatedById mới.
    delete entity.updatedBy;
    await this.settingsRepository.save(entity);

    const response = await this.getSettings();
    setContentLimits(response.effective);
    await this.redisService.set(
      REDIS_KEYS.contentLimits(),
      JSON.stringify(response.effective),
      REDIS_TTL.CONTENT_LIMITS_SECONDS,
    );
    return response;
  }

  private async refreshSnapshot(): Promise<void> {
    try {
      const cached = await this.redisService.get(REDIS_KEYS.contentLimits());
      if (cached) {
        setContentLimits(JSON.parse(cached) as ContentLimits);
        return;
      }
      const { effective } = await this.getSettings();
      setContentLimits(effective);
      await this.redisService.set(
        REDIS_KEYS.contentLimits(),
        JSON.stringify(effective),
        REDIS_TTL.CONTENT_LIMITS_SECONDS,
      );
    } catch (error) {
      this.logger.warn(
        `Không đọc được giới hạn nội dung, giữ giá trị đang áp dụng: ${(error as Error).message}`,
      );
    }
  }

  private findGlobal(): Promise<ContentLimitSetting | null> {
    return this.settingsRepository.findOne({
      where: { scope: GLOBAL_CONTENT_LIMIT_SCOPE, deletedAt: IsNull() },
      relations: ['updatedBy'],
    });
  }

  private toResponse(
    entity: ContentLimitSetting | null,
  ): ContentLimitSettingsResponse {
    const defaults = getDefaultContentLimitValues();
    const values = entity
      ? (Object.fromEntries(
          CONTENT_LIMIT_KEYS.map((key) => [key, entity[key]]),
        ) as ContentLimitValues)
      : defaults;
    const isUnlimited = entity?.isUnlimited ?? false;
    return {
      isUnlimited,
      values,
      effective: toEffectiveContentLimits(values, isUnlimited),
      defaults,
      updatedAt: entity?.updatedAt?.toISOString() ?? null,
      updatedByName: entity?.updatedBy?.fullName ?? null,
    };
  }
}
