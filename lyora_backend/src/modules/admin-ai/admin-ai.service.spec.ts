import { ConfigService } from '@nestjs/config';
import type { Repository } from 'typeorm';
import { UserRole } from '../../common/enums/role.enum';
import type { AiService } from '../ai/ai.service';
import type { AiUsageLog } from '../ai/entities/ai-usage-log.entity';
import {
  AiActorRole,
  AiFeatureType,
  AiUsageStatus,
} from '../ai/enums/ai-telemetry.enums';
import type { AiRuntimeConfigService } from '../ai/services/ai-runtime-config.service';
import type { AiUsageRecorderService } from '../ai/services/ai-usage-recorder.service';
import type { AiConversation } from '../ai-chat/entities/ai-conversation.entity';
import type { AiMessage } from '../ai-chat/entities/ai-message.entity';
import type { PostFeedback } from '../posts/entities/post-feedback.entity';
import type { PostModerationReview } from '../posts/entities/post-moderation-review.entity';
import type { Post } from '../posts/entities/post.entity';
import type { PostTaggingService } from '../posts/services/post-tagging.service';
import {
  AdminAiService,
  resolveRangeWindow,
  sanitizeCsvCell,
} from './admin-ai.service';

describe('AdminAiService', () => {
  const adminUser = {
    id: 'admin-1',
    email: 'admin@lyora.vn',
    role: UserRole.ADMIN,
  };

  function createMockQb(
    overrides: Partial<{
      getRawOne: unknown;
      getRawMany: unknown[];
      getMany: unknown[];
      getManyAndCount: [unknown[], number];
      getCount: number;
    }> = {},
  ) {
    const qb = {
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      innerJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      addGroupBy: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue(overrides.getRawOne ?? null),
      getRawMany: jest.fn().mockResolvedValue(overrides.getRawMany ?? []),
      getMany: jest.fn().mockResolvedValue(overrides.getMany ?? []),
      getManyAndCount: jest
        .fn()
        .mockResolvedValue(overrides.getManyAndCount ?? [[], 0]),
      getCount: jest.fn().mockResolvedValue(overrides.getCount ?? 0),
    };
    return qb;
  }

  it('sanitizes CSV cells against Excel formula injection and quotes commas/newlines', () => {
    expect(sanitizeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(sanitizeCsvCell('+cmd|calc')).toBe("'+cmd|calc");
    expect(sanitizeCsvCell('-10')).toBe("'-10");
    expect(sanitizeCsvCell('@mention')).toBe("'@mention");
    expect(sanitizeCsvCell('Xin chào, "Lyora"')).toBe('"Xin chào, ""Lyora"""');
    expect(sanitizeCsvCell(null)).toBe('');
  });

  it('builds continuous Vietnam timezone dateKeys for 7d/30d/90d ranges', () => {
    const fixedNow = new Date('2026-12-14T10:00:00+07:00');
    const win7 = resolveRangeWindow('7d', fixedNow);
    expect(win7.days).toBe(7);
    expect(win7.dateKeys).toHaveLength(7);
    expect(win7.dateKeys[0]).toBe('2026-12-08');
    expect(win7.dateKeys[6]).toBe('2026-12-14');

    const win30 = resolveRangeWindow('30d', fixedNow);
    expect(win30.dateKeys).toHaveLength(30);
  });

  it('never leaks API key in getSettings and exposes read-only infrastructure info', async () => {
    const usageRepo = {
      createQueryBuilder: jest.fn(() => createMockQb()),
    } as unknown as Repository<AiUsageLog>;
    const convRepo = {
      count: jest.fn().mockResolvedValue(0),
    } as unknown as Repository<AiConversation>;
    const msgRepo = {
      createQueryBuilder: jest.fn(() => createMockQb()),
    } as unknown as Repository<AiMessage>;
    const reviewRepo = {
      count: jest.fn().mockResolvedValue(0),
      createQueryBuilder: jest.fn(() => createMockQb()),
    } as unknown as Repository<PostModerationReview>;
    const postRepo = {
      count: jest.fn().mockResolvedValue(0),
      createQueryBuilder: jest.fn(() => createMockQb()),
    } as unknown as Repository<Post>;
    const feedbackRepo = {
      createQueryBuilder: jest.fn(() => createMockQb()),
    } as unknown as Repository<PostFeedback>;

    const aiService = {
      providerName: 'gemini',
      isAvailable: true,
      modelName: 'gemini-3.5-flash-lite',
      fallbackModelName: 'gemma-4-31b-it',
      pingConnection: jest.fn().mockResolvedValue({
        ok: true,
        provider: 'gemini',
        modelName: 'gemini-3.5-flash-lite',
        isFallback: false,
        latencyMs: 320,
        message: 'Kết nối ổn định',
      }),
    } as unknown as AiService;

    const runtimeConfigService = {
      getEffectiveSettings: jest.fn().mockResolvedValue({
        aiChatEnabled: true,
        aiChatHistoryLimit: 14,
        aiChatMaxOutputTokens: 1536,
        postSuggestionEnabled: true,
        postSuggestionDailyQuotaPerUser: 30,
        postModerationEnabled: true,
        postModerationFailMode: 'FAIL_CLOSED',
        postTaggingEnabled: true,
        postTaggingBatchSize: 20,
        feedRankingEnabled: true,
        messageSummaryEnabled: true,
        updatedAt: null,
        updatedById: null,
        updatedByName: null,
        updatedByEmail: null,
        updatedNote: null,
      }),
      updateSettings: jest.fn().mockResolvedValue({
        aiChatEnabled: true,
        aiChatHistoryLimit: 14,
        aiChatMaxOutputTokens: 1536,
        postSuggestionEnabled: true,
        postSuggestionDailyQuotaPerUser: 30,
        postModerationEnabled: true,
        postModerationFailMode: 'FAIL_CLOSED',
        postTaggingEnabled: true,
        postTaggingBatchSize: 20,
        feedRankingEnabled: true,
        messageSummaryEnabled: false,
        updatedAt: '2026-12-20T10:00:00.000Z',
        updatedById: 'admin-1',
        updatedByName: 'Admin',
        updatedByEmail: 'admin@lyora.vn',
        updatedNote: null,
      }),
    } as unknown as AiRuntimeConfigService;

    const emitToAllMock = jest.fn();
    const recordMock = jest.fn().mockResolvedValue(undefined);
    const recorder = {
      record: recordMock,
    } as unknown as AiUsageRecorderService;

    const configService = {
      get: jest.fn((_k: string, fallback: unknown) => fallback),
    } as unknown as ConfigService;

    const service = new AdminAiService(
      usageRepo,
      convRepo,
      msgRepo,
      reviewRepo,
      postRepo,
      feedbackRepo,
      aiService,
      runtimeConfigService,
      recorder,
      configService,
      undefined,
      undefined,
      { emitToAll: emitToAllMock } as never,
    );

    const settingsRes = await service.getSettings();
    expect(settingsRes.infrastructure.isApiKeyConfigured).toBe(true);
    expect(settingsRes.infrastructure.primaryModel).toBe(
      'gemini-3.5-flash-lite',
    );
    expect(
      'apiKey' in
        (settingsRes.infrastructure as unknown as Record<string, unknown>),
    ).toBe(false);

    await service.updateSettings({ messageSummaryEnabled: false }, adminUser);
    expect(emitToAllMock).toHaveBeenCalledWith(
      'ai.settings.updated',
      expect.objectContaining({
        aiChatEnabled: true,
        postSuggestionEnabled: true,
        postModerationEnabled: true,
        messageSummaryEnabled: false,
        updatedAt: '2026-12-20T10:00:00.000Z',
      }),
    );

    const healthRes = await service.runHealthCheck(adminUser);
    expect(healthRes.ok).toBe(true);
    expect(healthRes.latencyMs).toBe(320);
    expect(recordMock).toHaveBeenCalledWith(
      expect.objectContaining({
        feature: AiFeatureType.HEALTH_CHECK,
        status: AiUsageStatus.SUCCESS,
        userId: 'admin-1',
      }),
    );
  });

  it('computes overview KPIs, period delta, queues, and delegates manual tagging actions', async () => {
    const usageQbCurrent = createMockQb({
      getRawOne: {
        totalCalls: '100',
        successCalls: '96',
        errorCalls: '4',
        fallbackCalls: '5',
        avgLatencyMs: '750',
        p95LatencyMs: '1420',
        totalTokens: '125000',
        activeAiUsers: '18',
      },
    });
    const usageQbPrev = createMockQb({
      getRawOne: { totalCalls: '80', avgLatencyMs: '700' },
    });
    const usageQbPerFeature = createMockQb({
      getRawMany: [
        {
          feature: AiFeatureType.AI_CHAT,
          totalCalls: '60',
          successCalls: '58',
          avgLatencyMs: '900',
        },
        {
          feature: AiFeatureType.POST_MODERATION,
          totalCalls: '40',
          successCalls: '38',
          avgLatencyMs: '520',
        },
      ],
    });

    const usageRepo = {
      createQueryBuilder: jest
        .fn()
        .mockReturnValueOnce(usageQbCurrent)
        .mockReturnValueOnce(usageQbPrev)
        .mockReturnValueOnce(usageQbPerFeature),
    } as unknown as Repository<AiUsageLog>;

    const reviewRepo = {
      count: jest.fn().mockResolvedValue(3),
    } as unknown as Repository<PostModerationReview>;

    const postRepo = {
      count: jest.fn().mockResolvedValueOnce(12).mockResolvedValueOnce(2),
    } as unknown as Repository<Post>;

    const taggingService = {
      triggerManualBatch: jest.fn().mockResolvedValue({
        processed: 10,
        tagged: 9,
        retried: 1,
        failed: 0,
        remainingPending: 2,
      }),
      resetFailedPosts: jest.fn().mockResolvedValue(2),
    } as unknown as PostTaggingService;

    const service = new AdminAiService(
      usageRepo,
      {} as Repository<AiConversation>,
      {} as Repository<AiMessage>,
      reviewRepo,
      postRepo,
      {} as Repository<PostFeedback>,
      {
        providerName: 'gemini',
        isAvailable: true,
        modelName: 'gemini-3.5-flash-lite',
        fallbackModelName: 'gemma-4-31b-it',
      } as unknown as AiService,
      {
        getEffectiveSettings: jest.fn().mockResolvedValue({
          aiChatEnabled: true,
          aiChatHistoryLimit: 14,
          aiChatMaxOutputTokens: 1536,
          postSuggestionEnabled: true,
          postSuggestionDailyQuotaPerUser: 30,
          postModerationEnabled: true,
          postModerationFailMode: 'FAIL_CLOSED',
          postTaggingEnabled: false,
          postTaggingBatchSize: 20,
          feedRankingEnabled: true,
          messageSummaryEnabled: true,
          updatedAt: null,
          updatedById: null,
          updatedByName: null,
          updatedByEmail: null,
          updatedNote: null,
        }),
      } as unknown as AiRuntimeConfigService,
      { record: jest.fn() } as unknown as AiUsageRecorderService,
      {
        get: jest.fn((_k: string, fb: unknown) => fb),
      } as unknown as ConfigService,
      taggingService,
    );

    const overview = await service.getOverview({ range: '7d' });
    expect(overview.activeFeaturesCount).toBe(4);
    expect(overview.totalFeaturesCount).toBe(5);
    expect(overview.kpis.totalCalls).toBe(100);
    expect(overview.kpis.callsChangePct).toBe(25);
    expect(overview.kpis.successRatePct).toBe(96);
    expect(overview.kpis.fallbackRatePct).toBe(5);
    expect(overview.queues.pendingAiReviewsCount).toBe(3);
    expect(overview.queues.failedTaggingPostsCount).toBe(2);
    expect(overview.topFinding).toContain('3 bài viết đang chờ duyệt AI');

    const runRes = await service.runTaggingNow(adminUser);
    expect(runRes.tagged).toBe(9);

    const retryRes = await service.retryFailedTagging();
    expect(retryRes.resetCount).toBe(2);
  });

  it('computes analytics without running removed moderation/model/error queries', async () => {
    const usageCreateQb = jest.fn(() => createMockQb());
    const reviewCreateQb = jest.fn(() => createMockQb());
    const reviewCount = jest.fn().mockResolvedValue(0);

    const service = new AdminAiService(
      {
        createQueryBuilder: usageCreateQb,
      } as unknown as Repository<AiUsageLog>,
      {
        count: jest.fn().mockResolvedValue(4),
      } as unknown as Repository<AiConversation>,
      {
        createQueryBuilder: jest.fn(() => createMockQb()),
      } as unknown as Repository<AiMessage>,
      {
        count: reviewCount,
        createQueryBuilder: reviewCreateQb,
      } as unknown as Repository<PostModerationReview>,
      {
        createQueryBuilder: jest.fn(() => createMockQb()),
      } as unknown as Repository<Post>,
      {
        createQueryBuilder: jest.fn(() => createMockQb()),
      } as unknown as Repository<PostFeedback>,
      {
        providerName: 'gemini',
        isAvailable: true,
        modelName: 'gemini-3.5-flash-lite',
        fallbackModelName: 'gemma-4-31b-it',
      } as unknown as AiService,
      { getEffectiveSettings: jest.fn() } as unknown as AiRuntimeConfigService,
      { record: jest.fn() } as unknown as AiUsageRecorderService,
      {
        get: jest.fn((_k: string, fb: unknown) => fb),
      } as unknown as ConfigService,
    );

    const analytics = await service.getAnalytics({
      range: '7d',
      feature: 'ALL',
    });

    expect(analytics.dailySeries).toHaveLength(7);
    expect(analytics.featureBreakdown).toHaveLength(5);
    expect(analytics.chatAnalytics.totalConversations).toBe(4);
    expect(reviewCreateQb).not.toHaveBeenCalled();
    expect(reviewCount).not.toHaveBeenCalled();
    // Chỉ còn 5 truy vấn trên ai_usage_logs: daily, featureBreakdown, suggestionAgg, suggestionTone, taggingBatch
    expect(usageCreateQb).toHaveBeenCalledTimes(5);
  });

  it('orders paginated logs with unquoted TypeORM entity property paths in getLogs', async () => {
    const createdAt = new Date('2026-12-15T13:00:00.000Z');
    const logRow = {
      id: 'log-1',
      createdAt,
      feature: AiFeatureType.AI_CHAT,
      status: AiUsageStatus.SUCCESS,
      errorCode: null,
      provider: 'gemini',
      modelName: 'gemini-3.5-flash-lite',
      isFallback: false,
      latencyMs: 420,
      promptTokens: 100,
      outputTokens: 50,
      totalTokens: 150,
      actorRole: AiActorRole.CLIENT,
      user: {
        id: 'user-1',
        fullName: 'Nguyễn Văn A',
        email: 'a@lyora.vn',
        role: UserRole.CLIENT,
      },
      metadata: { source: 'chat' },
    } as unknown as AiUsageLog;

    const logsQb = createMockQb({
      getManyAndCount: [[logRow], 1],
    });

    const service = new AdminAiService(
      {
        createQueryBuilder: jest.fn(() => logsQb),
      } as unknown as Repository<AiUsageLog>,
      {} as Repository<AiConversation>,
      {} as Repository<AiMessage>,
      {} as Repository<PostModerationReview>,
      {} as Repository<Post>,
      {} as Repository<PostFeedback>,
      {
        providerName: 'gemini',
        isAvailable: true,
        modelName: 'gemini-3.5-flash-lite',
        fallbackModelName: 'gemma-4-31b-it',
      } as unknown as AiService,
      { getEffectiveSettings: jest.fn() } as unknown as AiRuntimeConfigService,
      { record: jest.fn() } as unknown as AiUsageRecorderService,
      {
        get: jest.fn((_k: string, fb: unknown) => fb),
      } as unknown as ConfigService,
    );

    const result = await service.getLogs({
      page: 1,
      limit: 15,
      range: '7d',
      feature: 'ALL',
      status: 'ALL',
    });

    expect(logsQb.orderBy).toHaveBeenCalledWith('log.createdAt', 'DESC');
    expect(logsQb.addOrderBy).toHaveBeenCalledWith('log.id', 'DESC');
    expect(logsQb.skip).toHaveBeenCalledWith(0);
    expect(logsQb.take).toHaveBeenCalledWith(15);
    expect(result.meta.totalItems).toBe(1);
    expect(result.items).toEqual([
      {
        id: 'log-1',
        createdAt: createdAt.toISOString(),
        feature: AiFeatureType.AI_CHAT,
        status: AiUsageStatus.SUCCESS,
        errorCode: null,
        provider: 'gemini',
        modelName: 'gemini-3.5-flash-lite',
        isFallback: false,
        latencyMs: 420,
        promptTokens: 100,
        outputTokens: 50,
        totalTokens: 150,
        actorRole: AiActorRole.CLIENT,
        user: {
          id: 'user-1',
          fullName: 'Nguyễn Văn A',
          email: 'a@lyora.vn',
          role: UserRole.CLIENT,
        },
        targets: [],
        metadata: { source: 'chat' },
      },
    ]);
  });

  it('orders CSV log export with unquoted TypeORM entity property paths in exportReportCsv', async () => {
    const createdAt = new Date('2026-12-15T13:00:00.000Z');
    const logRow = {
      id: 'log-2',
      createdAt,
      feature: AiFeatureType.POST_MODERATION,
      status: AiUsageStatus.SUCCESS,
      errorCode: null,
      provider: 'gemini',
      modelName: 'gemini-3.5-flash-lite',
      isFallback: false,
      latencyMs: 310,
      totalTokens: 90,
      actorRole: AiActorRole.SYSTEM,
      user: {
        email: 'mod@lyora.vn',
      },
    } as unknown as AiUsageLog;

    const exportQb = createMockQb({
      getMany: [logRow],
    });

    const service = new AdminAiService(
      {
        createQueryBuilder: jest.fn(() => exportQb),
      } as unknown as Repository<AiUsageLog>,
      {} as Repository<AiConversation>,
      {} as Repository<AiMessage>,
      {} as Repository<PostModerationReview>,
      {} as Repository<Post>,
      {} as Repository<PostFeedback>,
      {
        providerName: 'gemini',
        isAvailable: true,
        modelName: 'gemini-3.5-flash-lite',
        fallbackModelName: 'gemma-4-31b-it',
      } as unknown as AiService,
      { getEffectiveSettings: jest.fn() } as unknown as AiRuntimeConfigService,
      { record: jest.fn() } as unknown as AiUsageRecorderService,
      {
        get: jest.fn((_k: string, fb: unknown) => fb),
      } as unknown as ConfigService,
    );

    const result = await service.exportReportCsv({
      range: '7d',
      feature: 'ALL',
      type: 'logs',
    });

    expect(exportQb.orderBy).toHaveBeenCalledWith('log.createdAt', 'DESC');
    expect(exportQb.addOrderBy).toHaveBeenCalledWith('log.id', 'DESC');
    expect(result.rowCount).toBe(1);
    expect(result.mimeType).toBe('text/csv;charset=utf-8');
    expect(result.csvContent).toContain('2026-12-15T13:00:00.000Z');
    expect(result.csvContent).toContain('mod@lyora.vn');
  });
});
