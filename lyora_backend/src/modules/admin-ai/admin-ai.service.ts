import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, IsNull, Repository } from 'typeorm';
import { PaginationMetaDto } from '../../common/dto/api-response.dto';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { AiService } from '../ai/ai.service';
import { AiUsageLog } from '../ai/entities/ai-usage-log.entity';
import {
  AiActorRole,
  AiFeatureType,
  AiUsageStatus,
} from '../ai/enums/ai-telemetry.enums';
import { AiRuntimeConfigService } from '../ai/services/ai-runtime-config.service';
import { AiUsageRecorderService } from '../ai/services/ai-usage-recorder.service';
import { AiConversation } from '../ai-chat/entities/ai-conversation.entity';
import { AiMessage } from '../ai-chat/entities/ai-message.entity';
import {
  AiMessageSenderRole,
  AiMessageStatus,
  AiMessageType,
} from '../ai-chat/enums/ai-chat.enums';
import { PostFeedback } from '../posts/entities/post-feedback.entity';
import { PostModerationReview } from '../posts/entities/post-moderation-review.entity';
import { Post } from '../posts/entities/post.entity';
import {
  PostFeedbackType,
  PostModerationReviewStatus,
  PostModerationStatus,
  PostTopicsStatus,
} from '../posts/enums/post.enums';
import { PostTaggingService } from '../posts/services/post-tagging.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { AdminAiAnalyticsQueryDto } from './dto/admin-ai-analytics-query.dto';
import { AdminAiLogsQueryDto } from './dto/admin-ai-logs-query.dto';
import { AdminAiReportExportQueryDto } from './dto/admin-ai-report-export-query.dto';
import { UpdateAiSettingsDto } from './dto/update-ai-settings.dto';
import { AiActivityTargetsService } from './services/ai-activity-targets.service';
import type {
  AdminAiActivityTarget,
  AdminAiAnalyticsResponse,
  AdminAiCsvExportResponse,
  AdminAiDailySeriesPoint,
  AdminAiFeatureBreakdownItem,
  AdminAiFeatureFilter,
  AdminAiHealthCheckResponse,
  AdminAiInfrastructureInfo,
  AdminAiOverviewResponse,
  AdminAiRange,
  AdminAiReportSummaryResponse,
  AdminAiReportSummaryRow,
  AdminAiSettingsResponse,
  AdminAiTaggingRetryResponse,
  AdminAiTaggingRunResponse,
  AdminAiUsageLogItem,
  CoreAiFeatureType,
  PaginatedAdminAiLogsResponse,
} from './interfaces/admin-ai.interface';

const VIETNAM_TZ = 'Asia/Ho_Chi_Minh';
const MAX_CSV_LOG_EXPORT_ROWS = 5000;

export const CORE_AI_FEATURES: readonly CoreAiFeatureType[] = [
  AiFeatureType.AI_CHAT,
  AiFeatureType.POST_MODERATION,
  AiFeatureType.POST_SUGGESTION,
  AiFeatureType.POST_TAGGING,
  AiFeatureType.MESSAGE_SUMMARY,
] as const;

const FEATURE_LABELS_VI: Record<AiFeatureType, string> = {
  [AiFeatureType.AI_CHAT]: 'Trợ lý Lyora AI',
  [AiFeatureType.POST_MODERATION]: 'AI Kiểm duyệt bài viết',
  [AiFeatureType.POST_SUGGESTION]: 'AI Gợi ý nội dung',
  [AiFeatureType.POST_TAGGING]: 'AI Gắn chủ đề bài viết',
  [AiFeatureType.FRIEND_PROFILE_TAGGING]: 'AI Phân tích sở thích hồ sơ',
  [AiFeatureType.MESSAGE_SUMMARY]: 'AI Tóm tắt tin nhắn',
  [AiFeatureType.HEALTH_CHECK]: 'Kiểm tra kết nối AI',
  [AiFeatureType.SYSTEM_HEALTH_ASSESSMENT]: 'AI Đánh giá hệ thống',
};

const STATUS_LABELS_VI: Record<AiUsageStatus, string> = {
  [AiUsageStatus.SUCCESS]: 'Thành công',
  [AiUsageStatus.STOPPED]: 'Người dùng dừng',
  [AiUsageStatus.BLOCKED_SAFETY]: 'Bộ lọc an toàn chặn',
  [AiUsageStatus.RATE_LIMITED]: 'Giới hạn tốc độ / hạn mức',
  [AiUsageStatus.TIMEOUT]: 'Quá thời gian chờ',
  [AiUsageStatus.ERROR]: 'Lỗi xử lý',
};

function toInt(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.round(value);
  }
  if (typeof value === 'string') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return Math.round(parsed);
    }
  }
  return 0;
}

function toNullableNumber(value: unknown, decimals = 0): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  if (decimals <= 0) return Math.round(parsed);
  const factor = 10 ** decimals;
  return Math.round(parsed * factor) / factor;
}

function toPct(part: number, total: number, decimals = 1): number {
  if (total <= 0) return 0;
  const factor = 10 ** decimals;
  return Math.round((part / total) * 100 * factor) / factor;
}

function formatVietnamDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: VIETNAM_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export function resolveRangeWindow(
  range: AdminAiRange = '7d',
  now: Date = new Date(),
): {
  days: number;
  dateKeys: string[];
  currentStart: Date;
  previousStart: Date;
} {
  const days = range === '90d' ? 90 : range === '30d' ? 30 : 7;
  const todayKey = formatVietnamDateKey(now);
  const todayStart = new Date(`${todayKey}T00:00:00+07:00`);
  const dateKeys: string[] = [];

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const dayDate = new Date(todayStart.getTime() - offset * 86_400_000);
    dateKeys.push(formatVietnamDateKey(dayDate));
  }

  const currentStart = new Date(todayStart.getTime() - (days - 1) * 86_400_000);
  const previousStart = new Date(currentStart.getTime() - days * 86_400_000);

  return { days, dateKeys, currentStart, previousStart };
}

export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  const raw =
    typeof value === 'string'
      ? value
      : typeof value === 'number' || typeof value === 'boolean'
        ? String(value)
        : JSON.stringify(value);
  // Chống lỗi Excel Formula Injection (CSV Injection)
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

@Injectable()
export class AdminAiService {
  private readonly logger = new Logger(AdminAiService.name);

  constructor(
    @InjectRepository(AiUsageLog)
    private readonly usageLogRepository: Repository<AiUsageLog>,
    @InjectRepository(AiConversation)
    private readonly aiConversationRepository: Repository<AiConversation>,
    @InjectRepository(AiMessage)
    private readonly aiMessageRepository: Repository<AiMessage>,
    @InjectRepository(PostModerationReview)
    private readonly moderationReviewRepository: Repository<PostModerationReview>,
    @InjectRepository(Post)
    private readonly postRepository: Repository<Post>,
    @InjectRepository(PostFeedback)
    private readonly postFeedbackRepository: Repository<PostFeedback>,
    private readonly aiService: AiService,
    private readonly aiRuntimeConfigService: AiRuntimeConfigService,
    private readonly aiUsageRecorderService: AiUsageRecorderService,
    private readonly configService: ConfigService,
    @Optional()
    private readonly postTaggingService?: PostTaggingService,
    @Optional()
    private readonly aiActivityTargetsService?: AiActivityTargetsService,
    @Optional()
    private readonly realtimeGateway?: RealtimeGateway,
  ) {}

  getInfrastructureInfo(): AdminAiInfrastructureInfo {
    return {
      provider: this.aiService.providerName || 'gemini',
      isApiKeyConfigured: this.aiService.isAvailable,
      primaryModel:
        this.aiService.modelName ||
        this.configService.get<string>('ai.model', 'gemini-3.5-flash-lite'),
      fallbackModel:
        this.aiService.fallbackModelName ||
        this.configService.get<string>('ai.fallbackModel', 'gemma-4-31b-it'),
      requestTimeoutMs: this.configService.get<number>('ai.timeoutMs', 20000),
      chatStreamTimeoutMs: this.configService.get<number>(
        'ai.chatStreamTimeoutMs',
        60000,
      ),
    };
  }

  async getSettings(): Promise<AdminAiSettingsResponse> {
    const runtime = await this.aiRuntimeConfigService.getEffectiveSettings();
    return {
      runtime,
      infrastructure: this.getInfrastructureInfo(),
    };
  }

  async updateSettings(
    dto: UpdateAiSettingsDto,
    adminUser: AuthenticatedUser,
  ): Promise<AdminAiSettingsResponse> {
    const runtime = await this.aiRuntimeConfigService.updateSettings(
      dto,
      adminUser.id,
    );
    this.realtimeGateway?.emitToAll('ai.settings.updated', {
      aiChatEnabled: runtime.aiChatEnabled,
      postSuggestionEnabled: runtime.postSuggestionEnabled,
      postModerationEnabled: runtime.postModerationEnabled,
      messageSummaryEnabled: runtime.messageSummaryEnabled,
      updatedAt: runtime.updatedAt,
    });
    return {
      runtime,
      infrastructure: this.getInfrastructureInfo(),
    };
  }

  async runHealthCheck(
    adminUser: AuthenticatedUser,
  ): Promise<AdminAiHealthCheckResponse> {
    const result = await this.aiService.pingConnection();
    const checkedAt = new Date().toISOString();

    await this.aiUsageRecorderService.record({
      targets: [{ type: 'AI_SETTINGS' }],
      feature: AiFeatureType.HEALTH_CHECK,
      status: result.ok
        ? AiUsageStatus.SUCCESS
        : result.errorCode === 'RATE_LIMITED'
          ? AiUsageStatus.RATE_LIMITED
          : result.errorCode === 'TIMEOUT'
            ? AiUsageStatus.TIMEOUT
            : AiUsageStatus.ERROR,
      errorCode: result.errorCode ?? null,
      provider: result.provider,
      modelName: result.modelName,
      isFallback: result.isFallback,
      latencyMs: result.latencyMs,
      userId: adminUser.id,
      actorRole: AiActorRole.ADMIN,
      metadata: { source: 'admin_health_check' },
    });

    return {
      ...result,
      checkedAt,
    };
  }

  async runTaggingNow(
    adminUser: AuthenticatedUser,
  ): Promise<AdminAiTaggingRunResponse> {
    if (!this.postTaggingService) {
      return {
        processed: 0,
        tagged: 0,
        retried: 0,
        failed: 0,
        remainingPending: 0,
      };
    }
    return this.postTaggingService.triggerManualBatch(adminUser.id);
  }

  async retryFailedTagging(): Promise<AdminAiTaggingRetryResponse> {
    if (!this.postTaggingService) {
      return { resetCount: 0 };
    }
    const resetCount = await this.postTaggingService.resetFailedPosts();
    return { resetCount };
  }

  async getOverview(
    query: AdminAiAnalyticsQueryDto,
  ): Promise<AdminAiOverviewResponse> {
    const range: AdminAiRange = query.range ?? '7d';
    const { days, currentStart, previousStart } = resolveRangeWindow(range);
    const infrastructure = this.getInfrastructureInfo();

    const [
      settings,
      currentAgg,
      previousAgg,
      perFeatureRows,
      pendingAiReviewsCount,
      pendingTaggingPostsCount,
      failedTaggingPostsCount,
    ] = await Promise.all([
      this.aiRuntimeConfigService.getEffectiveSettings(),
      this.usageLogRepository
        .createQueryBuilder('log')
        .select('COUNT(*)', 'totalCalls')
        .addSelect(
          `COUNT(*) FILTER (WHERE log.status IN ('SUCCESS', 'STOPPED'))`,
          'successCalls',
        )
        .addSelect(
          `COUNT(*) FILTER (WHERE log.status IN ('ERROR', 'TIMEOUT', 'RATE_LIMITED'))`,
          'errorCalls',
        )
        .addSelect(
          'COUNT(*) FILTER (WHERE log."isFallback" = true)',
          'fallbackCalls',
        )
        .addSelect(
          'AVG(log."latencyMs") FILTER (WHERE log."latencyMs" IS NOT NULL)',
          'avgLatencyMs',
        )
        .addSelect(
          'PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY log."latencyMs") FILTER (WHERE log."latencyMs" IS NOT NULL)',
          'p95LatencyMs',
        )
        .addSelect('SUM(log."totalTokens")', 'totalTokens')
        .addSelect('COUNT(DISTINCT log."userId")', 'activeAiUsers')
        .where('log."deletedAt" IS NULL')
        .andWhere('log.feature IN (:...features)', {
          features: CORE_AI_FEATURES,
        })
        .andWhere('log."createdAt" >= :currentStart', { currentStart })
        .getRawOne<Record<string, unknown>>(),
      this.usageLogRepository
        .createQueryBuilder('log')
        .select('COUNT(*)', 'totalCalls')
        .addSelect(
          'AVG(log."latencyMs") FILTER (WHERE log."latencyMs" IS NOT NULL)',
          'avgLatencyMs',
        )
        .where('log."deletedAt" IS NULL')
        .andWhere('log.feature IN (:...features)', {
          features: CORE_AI_FEATURES,
        })
        .andWhere('log."createdAt" >= :previousStart', { previousStart })
        .andWhere('log."createdAt" < :currentStart', { currentStart })
        .getRawOne<Record<string, unknown>>(),
      this.usageLogRepository
        .createQueryBuilder('log')
        .select('log.feature', 'feature')
        .addSelect('COUNT(*)', 'totalCalls')
        .addSelect(
          `COUNT(*) FILTER (WHERE log.status IN ('SUCCESS', 'STOPPED'))`,
          'successCalls',
        )
        .addSelect(
          'AVG(log."latencyMs") FILTER (WHERE log."latencyMs" IS NOT NULL)',
          'avgLatencyMs',
        )
        .where('log."deletedAt" IS NULL')
        .andWhere('log.feature IN (:...features)', {
          features: CORE_AI_FEATURES,
        })
        .andWhere('log."createdAt" >= :currentStart', { currentStart })
        .groupBy('log.feature')
        .getRawMany<Record<string, unknown>>(),
      this.moderationReviewRepository.count({
        where: {
          status: PostModerationReviewStatus.PENDING,
          deletedAt: IsNull(),
        },
      }),
      this.postRepository.count({
        where: {
          topicsStatus: PostTopicsStatus.PENDING,
          moderationStatus: PostModerationStatus.ACTIVE,
          deletedAt: IsNull(),
        },
      }),
      this.postRepository.count({
        where: {
          topicsStatus: PostTopicsStatus.FAILED,
          moderationStatus: PostModerationStatus.ACTIVE,
          deletedAt: IsNull(),
        },
      }),
    ]);

    const totalCalls = toInt(currentAgg?.totalCalls);
    const previousPeriodCalls = toInt(previousAgg?.totalCalls);
    const successCalls = toInt(currentAgg?.successCalls);
    const errorCalls = toInt(currentAgg?.errorCalls);
    const fallbackCalls = toInt(currentAgg?.fallbackCalls);
    const avgLatencyMs = toNullableNumber(currentAgg?.avgLatencyMs, 0);
    const p95LatencyMs = toNullableNumber(currentAgg?.p95LatencyMs, 0);
    const previousAvgLatencyMs = toNullableNumber(previousAgg?.avgLatencyMs, 0);
    const totalTokens = toNullableNumber(currentAgg?.totalTokens, 0);
    const activeAiUsers = toInt(currentAgg?.activeAiUsers);

    const callsChangePct =
      previousPeriodCalls > 0
        ? Math.round(
            ((totalCalls - previousPeriodCalls) / previousPeriodCalls) * 1000,
          ) / 10
        : null;
    const successRatePct =
      totalCalls > 0 ? toPct(successCalls, totalCalls, 1) : null;
    const fallbackRatePct =
      totalCalls > 0 ? toPct(fallbackCalls, totalCalls, 1) : null;

    const featureMap = new Map<string, Record<string, unknown>>();
    for (const row of perFeatureRows) {
      if (typeof row.feature === 'string') {
        featureMap.set(row.feature, row);
      }
    }

    const enabledByFeature: Record<CoreAiFeatureType, boolean> = {
      [AiFeatureType.AI_CHAT]: settings.aiChatEnabled,
      [AiFeatureType.POST_MODERATION]: settings.postModerationEnabled,
      [AiFeatureType.POST_SUGGESTION]: settings.postSuggestionEnabled,
      [AiFeatureType.POST_TAGGING]: settings.postTaggingEnabled,
      [AiFeatureType.MESSAGE_SUMMARY]: settings.messageSummaryEnabled,
    };

    const featureStatuses = CORE_AI_FEATURES.map((feature) => {
      const row = featureMap.get(feature);
      const callsInRange = toInt(row?.totalCalls);
      const featureSuccess = toInt(row?.successCalls);
      return {
        feature,
        enabled: enabledByFeature[feature],
        callsInRange,
        successRatePct:
          callsInRange > 0 ? toPct(featureSuccess, callsInRange, 1) : null,
        avgLatencyMs: toNullableNumber(row?.avgLatencyMs, 0),
      };
    });

    const activeFeaturesCount = featureStatuses.filter((f) => f.enabled).length;

    const topFinding = this.buildTopFinding({
      days,
      isApiKeyConfigured: infrastructure.isApiKeyConfigured,
      activeFeaturesCount,
      totalCalls,
      successRatePct,
      errorCalls,
      pendingAiReviewsCount,
      failedTaggingPostsCount,
    });

    return {
      range,
      generatedAt: new Date().toISOString(),
      infrastructure,
      activeFeaturesCount,
      totalFeaturesCount: CORE_AI_FEATURES.length,
      feedRankingEnabled: settings.feedRankingEnabled,
      topFinding,
      kpis: {
        totalCalls,
        previousPeriodCalls,
        callsChangePct,
        successCalls,
        errorCalls,
        fallbackCalls,
        successRatePct,
        fallbackRatePct,
        avgLatencyMs,
        p95LatencyMs,
        previousAvgLatencyMs,
        totalTokens,
        activeAiUsers,
      },
      queues: {
        pendingAiReviewsCount,
        pendingTaggingPostsCount,
        failedTaggingPostsCount,
      },
      featureStatuses,
    };
  }

  async getAnalytics(
    query: AdminAiAnalyticsQueryDto,
  ): Promise<AdminAiAnalyticsResponse> {
    const range: AdminAiRange = query.range ?? '7d';
    const featureFilter: AdminAiFeatureFilter = query.feature ?? 'ALL';
    const { dateKeys, currentStart } = resolveRangeWindow(range);
    const activeFeatures: readonly CoreAiFeatureType[] =
      featureFilter === 'ALL' ? CORE_AI_FEATURES : [featureFilter];

    const [
      dailyRows,
      featureRows,
      chatAnalytics,
      suggestionAnalytics,
      taggingAnalytics,
    ] = await Promise.all([
      this.usageLogRepository
        .createQueryBuilder('log')
        .select(
          `TO_CHAR(log."createdAt" AT TIME ZONE '${VIETNAM_TZ}', 'YYYY-MM-DD')`,
          'day',
        )
        .addSelect('log.feature', 'feature')
        .addSelect('COUNT(*)', 'totalCalls')
        .addSelect(
          `COUNT(*) FILTER (WHERE log.status IN ('SUCCESS', 'STOPPED'))`,
          'successCalls',
        )
        .addSelect(
          `COUNT(*) FILTER (WHERE log.status IN ('ERROR', 'TIMEOUT', 'RATE_LIMITED'))`,
          'errorCalls',
        )
        .addSelect(
          'COUNT(*) FILTER (WHERE log."isFallback" = true)',
          'fallbackCalls',
        )
        .addSelect(
          'SUM(log."latencyMs") FILTER (WHERE log."latencyMs" IS NOT NULL)',
          'latencySum',
        )
        .addSelect(
          'COUNT(*) FILTER (WHERE log."latencyMs" IS NOT NULL)',
          'latencyCount',
        )
        .where('log."deletedAt" IS NULL')
        .andWhere('log.feature IN (:...features)', { features: activeFeatures })
        .andWhere('log."createdAt" >= :currentStart', { currentStart })
        .groupBy('day')
        .addGroupBy('log.feature')
        .orderBy('day', 'ASC')
        .getRawMany<Record<string, unknown>>(),
      this.usageLogRepository
        .createQueryBuilder('log')
        .select('log.feature', 'feature')
        .addSelect('COUNT(*)', 'totalCalls')
        .addSelect(
          `COUNT(*) FILTER (WHERE log.status IN ('SUCCESS', 'STOPPED'))`,
          'successCalls',
        )
        .addSelect(
          `COUNT(*) FILTER (WHERE log.status IN ('ERROR', 'TIMEOUT', 'RATE_LIMITED'))`,
          'errorCalls',
        )
        .addSelect(
          'COUNT(*) FILTER (WHERE log."isFallback" = true)',
          'fallbackCalls',
        )
        .addSelect(
          'AVG(log."latencyMs") FILTER (WHERE log."latencyMs" IS NOT NULL)',
          'avgLatencyMs',
        )
        .addSelect('COUNT(DISTINCT log."userId")', 'uniqueUsers')
        .where('log."deletedAt" IS NULL')
        .andWhere('log.feature IN (:...features)', {
          features: CORE_AI_FEATURES,
        })
        .andWhere('log."createdAt" >= :currentStart', { currentStart })
        .groupBy('log.feature')
        .getRawMany<Record<string, unknown>>(),
      this.buildChatAnalytics(currentStart),
      this.buildSuggestionAnalytics(currentStart),
      this.buildTaggingAnalytics(currentStart),
    ]);

    // Dựng chuỗi ngày liên tục (zero-filled) theo đúng múi giờ Việt Nam
    const dailyMap = new Map<
      string,
      AdminAiDailySeriesPoint & { latencySum: number; latencyCount: number }
    >();
    for (const date of dateKeys) {
      dailyMap.set(date, {
        date,
        totalCalls: 0,
        successCalls: 0,
        errorCalls: 0,
        fallbackCalls: 0,
        avgLatencyMs: null,
        latencySum: 0,
        latencyCount: 0,
        byFeature: {
          [AiFeatureType.AI_CHAT]: 0,
          [AiFeatureType.POST_MODERATION]: 0,
          [AiFeatureType.POST_SUGGESTION]: 0,
          [AiFeatureType.POST_TAGGING]: 0,
          [AiFeatureType.MESSAGE_SUMMARY]: 0,
        },
      });
    }

    for (const row of dailyRows) {
      const day = typeof row.day === 'string' ? row.day : '';
      const bucket = dailyMap.get(day);
      if (!bucket) continue;
      const calls = toInt(row.totalCalls);
      const feature = row.feature as CoreAiFeatureType;
      bucket.totalCalls += calls;
      bucket.successCalls += toInt(row.successCalls);
      bucket.errorCalls += toInt(row.errorCalls);
      bucket.fallbackCalls += toInt(row.fallbackCalls);
      bucket.latencySum += toInt(row.latencySum);
      bucket.latencyCount += toInt(row.latencyCount);
      if (feature in bucket.byFeature) {
        bucket.byFeature[feature] += calls;
      }
    }

    const dailySeries: AdminAiDailySeriesPoint[] = dateKeys.map((date) => {
      const b = dailyMap.get(date)!;
      return {
        date: b.date,
        totalCalls: b.totalCalls,
        successCalls: b.successCalls,
        errorCalls: b.errorCalls,
        fallbackCalls: b.fallbackCalls,
        avgLatencyMs:
          b.latencyCount > 0 ? Math.round(b.latencySum / b.latencyCount) : null,
        byFeature: b.byFeature,
      };
    });

    const featureMap = new Map<string, Record<string, unknown>>();
    let totalFeatureCalls = 0;
    for (const row of featureRows) {
      const calls = toInt(row.totalCalls);
      totalFeatureCalls += calls;
      if (typeof row.feature === 'string') {
        featureMap.set(row.feature, row);
      }
    }

    const featureBreakdown: AdminAiFeatureBreakdownItem[] =
      CORE_AI_FEATURES.map((feature) => {
        const row = featureMap.get(feature);
        const totalCalls = toInt(row?.totalCalls);
        const successCalls = toInt(row?.successCalls);
        return {
          feature,
          totalCalls,
          successCalls,
          errorCalls: toInt(row?.errorCalls),
          fallbackCalls: toInt(row?.fallbackCalls),
          successRatePct:
            totalCalls > 0 ? toPct(successCalls, totalCalls, 1) : null,
          avgLatencyMs: toNullableNumber(row?.avgLatencyMs, 0),
          uniqueUsers: toInt(row?.uniqueUsers),
          sharePct: toPct(totalCalls, totalFeatureCalls, 1),
        };
      }).sort((a, b) => b.totalCalls - a.totalCalls);

    return {
      range,
      featureFilter,
      generatedAt: new Date().toISOString(),
      dailySeries,
      featureBreakdown,
      chatAnalytics,
      suggestionAnalytics,
      taggingAnalytics,
    };
  }

  async getLogs(
    query: AdminAiLogsQueryDto,
  ): Promise<PaginatedAdminAiLogsResponse> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const range: AdminAiRange = query.range ?? '7d';
    const { currentStart } = resolveRangeWindow(range);

    const qb = this.usageLogRepository
      .createQueryBuilder('log')
      .leftJoinAndSelect('log.user', 'user')
      .where('log."deletedAt" IS NULL')
      .andWhere('log."createdAt" >= :currentStart', { currentStart });

    if (query.feature && query.feature !== 'ALL') {
      qb.andWhere('log.feature = :feature', { feature: query.feature });
    }
    if (query.status && query.status !== 'ALL') {
      qb.andWhere('log.status = :status', { status: query.status });
    }
    if (query.model?.trim()) {
      qb.andWhere('LOWER(COALESCE(log."modelName", \'\')) LIKE :model', {
        model: `%${query.model.trim().toLowerCase()}%`,
      });
    }
    if (query.search?.trim()) {
      const pattern = `%${query.search.trim().toLowerCase()}%`;
      qb.andWhere(
        new Brackets((searchQb) => {
          searchQb
            .where('LOWER(COALESCE(user."fullName", \'\')) LIKE :pattern', {
              pattern,
            })
            .orWhere("LOWER(COALESCE(user.email, '')) LIKE :pattern", {
              pattern,
            })
            .orWhere('LOWER(COALESCE(log."errorCode", \'\')) LIKE :pattern', {
              pattern,
            })
            .orWhere('LOWER(COALESCE(log."modelName", \'\')) LIKE :pattern', {
              pattern,
            });
        }),
      );
    }

    const [rows, total] = await qb
      .orderBy('log.createdAt', 'DESC')
      .addOrderBy('log.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const targetsByLogId =
      (await this.aiActivityTargetsService?.resolve(rows)) ??
      new Map<string, AdminAiActivityTarget[]>();

    const items: AdminAiUsageLogItem[] = rows.map((row) => ({
      id: row.id,
      createdAt: row.createdAt.toISOString(),
      feature: row.feature,
      status: row.status,
      errorCode: row.errorCode ?? null,
      provider: row.provider,
      modelName: row.modelName ?? null,
      isFallback: Boolean(row.isFallback),
      latencyMs: row.latencyMs ?? null,
      promptTokens: row.promptTokens ?? null,
      outputTokens: row.outputTokens ?? null,
      totalTokens: row.totalTokens ?? null,
      actorRole: row.actorRole ?? null,
      user: row.user
        ? {
            id: row.user.id,
            fullName: row.user.fullName,
            email: row.user.email,
            role: row.user.role,
          }
        : null,
      targets: targetsByLogId.get(row.id) ?? [],
      metadata: row.metadata ?? {},
    }));

    return {
      items,
      meta: new PaginationMetaDto(page, limit, total),
    };
  }

  async getReportSummary(
    query: AdminAiAnalyticsQueryDto,
  ): Promise<AdminAiReportSummaryResponse> {
    const range: AdminAiRange = query.range ?? '7d';
    const featureFilter: AdminAiFeatureFilter = query.feature ?? 'ALL';
    const { currentStart } = resolveRangeWindow(range);
    const activeFeatures: readonly CoreAiFeatureType[] =
      featureFilter === 'ALL' ? CORE_AI_FEATURES : [featureFilter];

    const rawRows = await this.usageLogRepository
      .createQueryBuilder('log')
      .select(
        `TO_CHAR(log."createdAt" AT TIME ZONE '${VIETNAM_TZ}', 'YYYY-MM-DD')`,
        'day',
      )
      .addSelect('log.feature', 'feature')
      .addSelect('COUNT(*)', 'totalCalls')
      .addSelect(
        `COUNT(*) FILTER (WHERE log.status IN ('SUCCESS', 'STOPPED'))`,
        'successCalls',
      )
      .addSelect(
        `COUNT(*) FILTER (WHERE log.status IN ('ERROR', 'TIMEOUT', 'RATE_LIMITED'))`,
        'errorCalls',
      )
      .addSelect(
        'COUNT(*) FILTER (WHERE log."isFallback" = true)',
        'fallbackCalls',
      )
      .addSelect(
        'SUM(log."latencyMs") FILTER (WHERE log."latencyMs" IS NOT NULL)',
        'latencySum',
      )
      .addSelect(
        'COUNT(*) FILTER (WHERE log."latencyMs" IS NOT NULL)',
        'latencyCount',
      )
      .addSelect('SUM(log."totalTokens")', 'totalTokens')
      .where('log."deletedAt" IS NULL')
      .andWhere('log.feature IN (:...features)', { features: activeFeatures })
      .andWhere('log."createdAt" >= :currentStart', { currentStart })
      .groupBy('day')
      .addGroupBy('log.feature')
      .orderBy('day', 'DESC')
      .addOrderBy('log.feature', 'ASC')
      .getRawMany<Record<string, unknown>>();

    let totalCalls = 0;
    let totalSuccess = 0;
    let totalErrors = 0;
    let totalFallback = 0;
    let totalLatencySum = 0;
    let totalLatencyCount = 0;
    let totalTokensAcc = 0;
    let hasAnyTokens = false;

    const rows: AdminAiReportSummaryRow[] = rawRows.map((r) => {
      const calls = toInt(r.totalCalls);
      const success = toInt(r.successCalls);
      const errors = toInt(r.errorCalls);
      const fallback = toInt(r.fallbackCalls);
      const latSum = toInt(r.latencySum);
      const latCount = toInt(r.latencyCount);
      const tokens = toNullableNumber(r.totalTokens, 0);

      totalCalls += calls;
      totalSuccess += success;
      totalErrors += errors;
      totalFallback += fallback;
      totalLatencySum += latSum;
      totalLatencyCount += latCount;
      if (tokens !== null) {
        totalTokensAcc += tokens;
        hasAnyTokens = true;
      }

      return {
        date: typeof r.day === 'string' ? r.day : '',
        feature: r.feature as CoreAiFeatureType,
        totalCalls: calls,
        successCalls: success,
        errorCalls: errors,
        fallbackCalls: fallback,
        successRatePct: calls > 0 ? toPct(success, calls, 1) : null,
        avgLatencyMs: latCount > 0 ? Math.round(latSum / latCount) : null,
        totalTokens: tokens,
      };
    });

    return {
      range,
      featureFilter,
      generatedAt: new Date().toISOString(),
      totals: {
        totalCalls,
        successCalls: totalSuccess,
        errorCalls: totalErrors,
        fallbackCalls: totalFallback,
        successRatePct:
          totalCalls > 0 ? toPct(totalSuccess, totalCalls, 1) : null,
        avgLatencyMs:
          totalLatencyCount > 0
            ? Math.round(totalLatencySum / totalLatencyCount)
            : null,
        totalTokens: hasAnyTokens ? totalTokensAcc : null,
      },
      rows,
    };
  }

  async exportReportCsv(
    query: AdminAiReportExportQueryDto,
  ): Promise<AdminAiCsvExportResponse> {
    const range: AdminAiRange = query.range ?? '7d';
    const featureFilter: AdminAiFeatureFilter = query.feature ?? 'ALL';
    const exportType = query.type ?? 'summary';
    const todaySlug = formatVietnamDateKey(new Date()).replace(/-/g, '');
    const generatedAt = new Date().toISOString();

    if (exportType === 'logs') {
      const { currentStart } = resolveRangeWindow(range);
      const qb = this.usageLogRepository
        .createQueryBuilder('log')
        .leftJoinAndSelect('log.user', 'user')
        .where('log."deletedAt" IS NULL')
        .andWhere('log."createdAt" >= :currentStart', { currentStart });

      if (featureFilter !== 'ALL') {
        qb.andWhere('log.feature = :feature', { feature: featureFilter });
      }

      const logs = await qb
        .orderBy('log.createdAt', 'DESC')
        .addOrderBy('log.id', 'DESC')
        .take(MAX_CSV_LOG_EXPORT_ROWS)
        .getMany();

      const header = [
        'Thời gian (UTC)',
        'Tính năng AI',
        'Trạng thái',
        'Mã lỗi',
        'Model',
        'Model dự phòng',
        'Độ trễ (ms)',
        'Tổng token',
        'Vai trò tác nhân',
        'Email người thực hiện',
      ];

      const lines = [
        header.map(sanitizeCsvCell).join(','),
        ...logs.map((row) =>
          [
            row.createdAt.toISOString(),
            FEATURE_LABELS_VI[row.feature] ?? row.feature,
            STATUS_LABELS_VI[row.status] ?? row.status,
            row.errorCode ?? '',
            row.modelName ?? '',
            row.isFallback ? 'Có' : 'Không',
            row.latencyMs ?? '',
            row.totalTokens ?? '',
            row.actorRole ?? '',
            row.user?.email ?? '',
          ]
            .map(sanitizeCsvCell)
            .join(','),
        ),
      ];

      return {
        filename: `lyora-ai-nhat-ky-${range}-${todaySlug}.csv`,
        mimeType: 'text/csv;charset=utf-8',
        generatedAt,
        rowCount: logs.length,
        csvContent: lines.join('\r\n'),
      };
    }

    const summary = await this.getReportSummary({
      range,
      feature: featureFilter,
    });
    const header = [
      'Ngày',
      'Tính năng AI',
      'Tổng lượt gọi',
      'Thành công',
      'Tỷ lệ thành công (%)',
      'Lỗi',
      'Chuyển model dự phòng',
      'Độ trễ trung bình (ms)',
      'Tổng token',
    ];

    const lines = [
      header.map(sanitizeCsvCell).join(','),
      ...summary.rows.map((row) =>
        [
          row.date,
          FEATURE_LABELS_VI[row.feature] ?? row.feature,
          row.totalCalls,
          row.successCalls,
          row.successRatePct ?? '',
          row.errorCalls,
          row.fallbackCalls,
          row.avgLatencyMs ?? '',
          row.totalTokens ?? '',
        ]
          .map(sanitizeCsvCell)
          .join(','),
      ),
    ];

    return {
      filename: `lyora-ai-bao-cao-${range}-${todaySlug}.csv`,
      mimeType: 'text/csv;charset=utf-8',
      generatedAt,
      rowCount: summary.rows.length,
      csvContent: lines.join('\r\n'),
    };
  }

  private async buildChatAnalytics(
    currentStart: Date,
  ): Promise<AdminAiAnalyticsResponse['chatAnalytics']> {
    const [totalConversations, msgAgg, typeRows, statusRows, roleRows] =
      await Promise.all([
        this.aiConversationRepository.count({
          where: { deletedAt: IsNull() },
        }),
        this.aiMessageRepository
          .createQueryBuilder('m')
          .select(
            `COUNT(*) FILTER (WHERE m.sender_role = '${AiMessageSenderRole.USER}')`,
            'userMessagesCount',
          )
          .addSelect(
            `COUNT(*) FILTER (WHERE m.sender_role = '${AiMessageSenderRole.ASSISTANT}')`,
            'assistantMessagesCount',
          )
          .addSelect(
            `AVG(m.latency_ms) FILTER (WHERE m.sender_role = '${AiMessageSenderRole.ASSISTANT}' AND m.latency_ms IS NOT NULL)`,
            'avgLatencyMs',
          )
          .where('m."deletedAt" IS NULL')
          .andWhere('m."createdAt" >= :currentStart', { currentStart })
          .getRawOne<Record<string, unknown>>(),
        this.aiMessageRepository
          .createQueryBuilder('m')
          .select('m.type', 'type')
          .addSelect('COUNT(*)', 'count')
          .where('m."deletedAt" IS NULL')
          .andWhere('m.sender_role = :senderRole', {
            senderRole: AiMessageSenderRole.USER,
          })
          .andWhere('m."createdAt" >= :currentStart', { currentStart })
          .groupBy('m.type')
          .getRawMany<Record<string, unknown>>(),
        this.aiMessageRepository
          .createQueryBuilder('m')
          .select('m.status', 'status')
          .addSelect('COUNT(*)', 'count')
          .where('m."deletedAt" IS NULL')
          .andWhere('m.sender_role = :senderRole', {
            senderRole: AiMessageSenderRole.ASSISTANT,
          })
          .andWhere('m."createdAt" >= :currentStart', { currentStart })
          .groupBy('m.status')
          .getRawMany<Record<string, unknown>>(),
        this.aiMessageRepository
          .createQueryBuilder('m')
          .innerJoin('m.conversation', 'conv')
          .innerJoin('conv.user', 'u')
          .select('u.role', 'role')
          .addSelect('COUNT(*)', 'count')
          .where('m."deletedAt" IS NULL')
          .andWhere('m.sender_role = :senderRole', {
            senderRole: AiMessageSenderRole.USER,
          })
          .andWhere('m."createdAt" >= :currentStart', { currentStart })
          .groupBy('u.role')
          .getRawMany<Record<string, unknown>>(),
      ]);

    const typeMap = new Map<string, number>();
    let totalTyped = 0;
    for (const row of typeRows) {
      const count = toInt(row.count);
      totalTyped += count;
      if (typeof row.type === 'string') {
        typeMap.set(row.type, count);
      }
    }

    const statusMap = new Map<string, number>();
    let totalStatuses = 0;
    for (const row of statusRows) {
      const count = toInt(row.count);
      totalStatuses += count;
      if (typeof row.status === 'string') {
        statusMap.set(row.status, count);
      }
    }

    const roleMap = new Map<string, number>();
    let totalRoles = 0;
    for (const row of roleRows) {
      const count = toInt(row.count);
      totalRoles += count;
      if (typeof row.role === 'string') {
        roleMap.set(row.role, count);
      }
    }

    return {
      totalConversations,
      userMessagesCount: toInt(msgAgg?.userMessagesCount),
      assistantMessagesCount: toInt(msgAgg?.assistantMessagesCount),
      byRole: (['CLIENT', 'ADMIN'] as const).map((role) => {
        const count = roleMap.get(role) ?? 0;
        return { role, count, sharePct: toPct(count, totalRoles, 1) };
      }),
      byMessageType: (
        [
          AiMessageType.TEXT,
          AiMessageType.IMAGE,
          AiMessageType.AUDIO,
          AiMessageType.POST,
        ] as const
      ).map((type) => {
        const count = typeMap.get(type) ?? 0;
        return { type, count, sharePct: toPct(count, totalTyped, 1) };
      }),
      byStatus: (
        [
          AiMessageStatus.COMPLETED,
          AiMessageStatus.STOPPED,
          AiMessageStatus.ERROR,
        ] as const
      ).map((status) => {
        const count = statusMap.get(status) ?? 0;
        return { status, count, sharePct: toPct(count, totalStatuses, 1) };
      }),
      avgLatencyMs: toNullableNumber(msgAgg?.avgLatencyMs, 0),
    };
  }

  private async buildSuggestionAnalytics(
    currentStart: Date,
  ): Promise<AdminAiAnalyticsResponse['suggestionAnalytics']> {
    const [agg, toneRows] = await Promise.all([
      this.usageLogRepository
        .createQueryBuilder('log')
        .select('COUNT(*)', 'totalCalls')
        .addSelect(
          `COUNT(*) FILTER (WHERE log.status = '${AiUsageStatus.SUCCESS}')`,
          'successCalls',
        )
        .addSelect(
          `COUNT(*) FILTER (WHERE log."errorCode" = 'DAILY_QUOTA_EXCEEDED')`,
          'quotaBlockedCalls',
        )
        .addSelect(
          `COUNT(*) FILTER (WHERE (log.metadata->>'hasMedia') = 'true')`,
          'withMediaCount',
        )
        .where('log."deletedAt" IS NULL')
        .andWhere('log.feature = :feature', {
          feature: AiFeatureType.POST_SUGGESTION,
        })
        .andWhere('log."createdAt" >= :currentStart', { currentStart })
        .getRawOne<Record<string, unknown>>(),
      this.usageLogRepository
        .createQueryBuilder('log')
        .select(`COALESCE(log.metadata->>'tone', 'FRIENDLY')`, 'tone')
        .addSelect('COUNT(*)', 'count')
        .where('log."deletedAt" IS NULL')
        .andWhere('log.feature = :feature', {
          feature: AiFeatureType.POST_SUGGESTION,
        })
        .andWhere('log."createdAt" >= :currentStart', { currentStart })
        .groupBy(`COALESCE(log.metadata->>'tone', 'FRIENDLY')`)
        .orderBy('COUNT(*)', 'DESC')
        .getRawMany<Record<string, unknown>>(),
    ]);

    const totalCalls = toInt(agg?.totalCalls);
    const withMediaCount = toInt(agg?.withMediaCount);
    const totalToneHits = toneRows.reduce(
      (sum, row) => sum + toInt(row.count),
      0,
    );

    return {
      totalCalls,
      successCalls: toInt(agg?.successCalls),
      quotaBlockedCalls: toInt(agg?.quotaBlockedCalls),
      withMediaCount,
      withMediaPct:
        totalCalls > 0 ? toPct(withMediaCount, totalCalls, 1) : null,
      byTone: toneRows.map((row) => {
        const count = toInt(row.count);
        return {
          tone: typeof row.tone === 'string' ? row.tone : 'FRIENDLY',
          count,
          sharePct: toPct(count, totalToneHits, 1),
        };
      }),
    };
  }

  private async buildTaggingAnalytics(
    currentStart: Date,
  ): Promise<AdminAiAnalyticsResponse['taggingAnalytics']> {
    const [statusRows, topicRows, hiddenFeedbackCount, batchAgg] =
      await Promise.all([
        this.postRepository
          .createQueryBuilder('p')
          .select('p."topicsStatus"', 'status')
          .addSelect('COUNT(*)', 'count')
          .where('p."deletedAt" IS NULL')
          .andWhere('p."moderationStatus" = :activeStatus', {
            activeStatus: PostModerationStatus.ACTIVE,
          })
          .groupBy('p."topicsStatus"')
          .getRawMany<Record<string, unknown>>(),
        this.postRepository
          .createQueryBuilder('p')
          .select('t.topic', 'topicKey')
          .addSelect('COUNT(*)', 'count')
          .innerJoin('unnest(p.topics)', 't(topic)', 'true')
          .where('p."deletedAt" IS NULL')
          .andWhere('p."moderationStatus" = :activeStatus', {
            activeStatus: PostModerationStatus.ACTIVE,
          })
          .groupBy('t.topic')
          .orderBy('COUNT(*)', 'DESC')
          .limit(8)
          .getRawMany<Record<string, unknown>>()
          .catch((error: Error) => {
            this.logger.warn(
              `Không thể tổng hợp chủ đề bài viết: ${error.message}`,
            );
            return [] as Array<Record<string, unknown>>;
          }),
        this.postFeedbackRepository
          .createQueryBuilder('f')
          .where('f."deletedAt" IS NULL')
          .andWhere('f.type = :hideType', { hideType: PostFeedbackType.HIDE })
          .andWhere('f."createdAt" >= :currentStart', { currentStart })
          .getCount(),
        this.usageLogRepository
          .createQueryBuilder('log')
          .select('COUNT(*)', 'batchRunsCount')
          .addSelect(
            'AVG(log."latencyMs") FILTER (WHERE log."latencyMs" IS NOT NULL)',
            'avgBatchLatencyMs',
          )
          .where('log."deletedAt" IS NULL')
          .andWhere('log.feature = :feature', {
            feature: AiFeatureType.POST_TAGGING,
          })
          .andWhere('log."createdAt" >= :currentStart', { currentStart })
          .getRawOne<Record<string, unknown>>(),
      ]);

    const statusCounts = {
      DONE: 0,
      PENDING: 0,
      SKIPPED: 0,
      FAILED: 0,
    };
    for (const row of statusRows) {
      const key = row.status as keyof typeof statusCounts;
      if (key in statusCounts) {
        statusCounts[key] = toInt(row.count);
      }
    }

    const totalActivePosts =
      statusCounts.DONE +
      statusCounts.PENDING +
      statusCounts.SKIPPED +
      statusCounts.FAILED;
    const eligiblePosts =
      statusCounts.DONE + statusCounts.PENDING + statusCounts.FAILED;
    const totalTopicHits = topicRows.reduce(
      (sum, row) => sum + toInt(row.count),
      0,
    );

    return {
      totalActivePosts,
      statusCounts,
      coveragePct:
        eligiblePosts > 0 ? toPct(statusCounts.DONE, eligiblePosts, 1) : null,
      topTopics: topicRows.map((row) => {
        const count = toInt(row.count);
        return {
          topicKey: typeof row.topicKey === 'string' ? row.topicKey : 'OTHER',
          count,
          sharePct: toPct(count, totalTopicHits, 1),
        };
      }),
      hiddenFeedbackCount,
      batchRunsCount: toInt(batchAgg?.batchRunsCount),
      avgBatchLatencyMs: toNullableNumber(batchAgg?.avgBatchLatencyMs, 0),
    };
  }

  private buildTopFinding(params: {
    days: number;
    isApiKeyConfigured: boolean;
    activeFeaturesCount: number;
    totalCalls: number;
    successRatePct: number | null;
    errorCalls: number;
    pendingAiReviewsCount: number;
    failedTaggingPostsCount: number;
  }): string {
    if (!params.isApiKeyConfigured) {
      return 'Chưa cấu hình khóa GEMINI_API_KEY trên máy chủ backend — các tính năng AI hiện chưa thể kết nối tới nhà cung cấp.';
    }

    const alerts: string[] = [];
    if (params.pendingAiReviewsCount > 0) {
      alerts.push(`${params.pendingAiReviewsCount} bài viết đang chờ duyệt AI`);
    }
    if (params.failedTaggingPostsCount > 0) {
      alerts.push(`${params.failedTaggingPostsCount} bài gắn chủ đề bị lỗi`);
    }
    if (alerts.length > 0) {
      const suffix =
        params.totalCalls > 0 && params.successRatePct !== null
          ? ` · Tỷ lệ thành công ${params.days} ngày qua đạt ${params.successRatePct}%.`
          : '.';
      return `Cần chú ý: ${alerts.join(' và ')}${suffix}`;
    }

    if (params.totalCalls === 0) {
      return `${params.activeFeaturesCount}/4 tính năng AI đang bật — chưa ghi nhận lượt xử lý AI mới trong ${params.days} ngày qua.`;
    }

    if (
      params.errorCalls > 0 &&
      params.successRatePct !== null &&
      params.successRatePct < 95
    ) {
      return `Phát sinh ${params.errorCalls} lượt lỗi trong ${params.days} ngày qua (tỷ lệ thành công ${params.successRatePct}%) — nên kiểm tra kết nối và nhật ký lỗi AI.`;
    }

    return `${params.activeFeaturesCount}/4 tính năng AI đang hoạt động ổn định · ${params.totalCalls.toLocaleString('vi-VN')} lượt xử lý trong ${params.days} ngày qua (thành công ${params.successRatePct ?? 100}%).`;
  }
}
