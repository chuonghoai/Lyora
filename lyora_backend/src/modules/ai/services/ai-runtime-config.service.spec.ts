import { ConfigService } from '@nestjs/config';
import type { Repository } from 'typeorm';
import type { RedisService } from '../../../redis/redis.service';
import {
  AiFeatureSetting,
  GLOBAL_AI_SETTINGS_SCOPE,
} from '../entities/ai-feature-setting.entity';
import { AiRuntimeConfigService } from './ai-runtime-config.service';

describe('AiRuntimeConfigService', () => {
  const createConfigService = (overrides: Record<string, unknown> = {}) => {
    const values: Record<string, unknown> = {
      'ai.chatHistoryLimit': 14,
      'ai.chatMaxOutputTokens': 1536,
      'ai.dailyQuotaPerUser': 30,
      'ai.postModerationEnabled': true,
      'ai.postModerationFailMode': 'FAIL_CLOSED',
      'feed.topicTaggingEnabled': true,
      'feed.topicTaggingBatchSize': 20,
      'feed.rankingEnabled': true,
      'ai.messageSummaryEnabled': true,
      ...overrides,
    };
    return {
      get: jest.fn((key: string, fallback?: unknown) =>
        key in values ? values[key] : fallback,
      ),
    } as unknown as ConfigService;
  };

  it('returns cached settings from Redis without querying database', async () => {
    const cached = {
      aiChatEnabled: false,
      aiChatHistoryLimit: 10,
      aiChatMaxOutputTokens: 1024,
      postSuggestionEnabled: true,
      postSuggestionDailyQuotaPerUser: 50,
      postModerationEnabled: true,
      postModerationFailMode: 'FAIL_OPEN',
      postTaggingEnabled: true,
      postTaggingBatchSize: 25,
      feedRankingEnabled: false,
      messageSummaryEnabled: false,
      updatedAt: '2026-12-14T10:00:00.000Z',
      updatedById: 'admin-1',
      updatedByName: 'Admin Lyora',
      updatedByEmail: 'admin@lyora.vn',
      updatedNote: 'Tạm dừng chat để bảo trì',
    };

    const findOneMock = jest.fn();
    const repo = {
      findOne: findOneMock,
    } as unknown as Repository<AiFeatureSetting>;

    const redis = {
      get: jest.fn().mockResolvedValue(JSON.stringify(cached)),
      set: jest.fn(),
      del: jest.fn(),
    } as unknown as RedisService;

    const service = new AiRuntimeConfigService(
      repo,
      createConfigService(),
      redis,
    );

    const result = await service.getEffectiveSettings();
    expect(result.aiChatEnabled).toBe(false);
    expect(result.postModerationFailMode).toBe('FAIL_OPEN');
    expect(result.feedRankingEnabled).toBe(false);
    expect(result.messageSummaryEnabled).toBe(false);
    expect(findOneMock).not.toHaveBeenCalled();
  });

  it('falls back to env defaults when no DB record exists and writes cache', async () => {
    const repo = {
      findOne: jest.fn().mockResolvedValue(null),
    } as unknown as Repository<AiFeatureSetting>;
    const setMock = jest.fn().mockResolvedValue(undefined);
    const redis = {
      get: jest.fn().mockResolvedValue(null),
      set: setMock,
      del: jest.fn(),
    } as unknown as RedisService;

    const service = new AiRuntimeConfigService(
      repo,
      createConfigService({ 'ai.dailyQuotaPerUser': 45 }),
      redis,
    );

    const result = await service.getEffectiveSettings();
    expect(result.postSuggestionDailyQuotaPerUser).toBe(45);
    expect(result.aiChatEnabled).toBe(true);
    expect(result.messageSummaryEnabled).toBe(true);
    expect(setMock).toHaveBeenCalledTimes(1);
  });

  it('upserts settings, clamps numeric bounds, and refreshes Redis cache', async () => {
    const storedEntity: Partial<AiFeatureSetting> = {
      id: 'setting-1',
      scope: GLOBAL_AI_SETTINGS_SCOPE,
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
      updatedAt: new Date('2026-12-14T12:00:00.000Z'),
    };

    const repo = {
      findOne: jest
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          ...storedEntity,
          aiChatEnabled: false,
          aiChatHistoryLimit: 30,
          postSuggestionDailyQuotaPerUser: 200,
          postModerationFailMode: 'FAIL_OPEN',
          messageSummaryEnabled: false,
          updatedById: 'admin-1',
          updatedNote: 'Tăng hạn mức gợi ý',
        }),
      create: jest.fn((data: Partial<AiFeatureSetting>) => ({
        ...data,
        id: 'setting-1',
      })),
      save: jest.fn((entity: AiFeatureSetting) => Promise.resolve(entity)),
    } as unknown as Repository<AiFeatureSetting>;

    const setMock = jest.fn().mockResolvedValue(undefined);
    const delMock = jest.fn().mockResolvedValue(undefined);
    const redis = {
      get: jest.fn().mockResolvedValue(null),
      set: setMock,
      del: delMock,
    } as unknown as RedisService;

    const service = new AiRuntimeConfigService(
      repo,
      createConfigService(),
      redis,
    );

    const updated = await service.updateSettings(
      {
        aiChatEnabled: false,
        aiChatHistoryLimit: 99,
        postSuggestionDailyQuotaPerUser: 999,
        postModerationFailMode: 'FAIL_OPEN',
        messageSummaryEnabled: false,
        updatedNote: 'Tăng hạn mức gợi ý',
      },
      'admin-1',
    );

    expect(updated.aiChatEnabled).toBe(false);
    expect(updated.aiChatHistoryLimit).toBe(30);
    expect(updated.postSuggestionDailyQuotaPerUser).toBe(200);
    expect(updated.postModerationFailMode).toBe('FAIL_OPEN');
    expect(updated.messageSummaryEnabled).toBe(false);
    expect(delMock).toHaveBeenCalledTimes(1);
    expect(setMock).toHaveBeenCalledTimes(1);
  });
});
