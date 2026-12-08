import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { REDIS_KEYS } from '../../../common/constants/redis-keys.constant';
import { RedisService } from '../../../redis/redis.service';
import { AiService } from '../../ai/ai.service';
import { AiProviderError } from '../../ai/interfaces/ai-provider.interface';
import { AiMediaFetcherService } from '../../ai/services/ai-media-fetcher.service';
import {
  PostAiModerationSeverity,
  PostAiViolationCategory,
  PostMediaType,
  PostModerationReviewActionType,
  PostVisibility,
} from '../enums/post.enums';
import { PostAiModerationService } from './post-ai-moderation.service';

describe('PostAiModerationService', () => {
  function createService(overrides?: {
    enabled?: boolean;
    failMode?: 'FAIL_CLOSED' | 'FAIL_OPEN';
  }) {
    const generateStructuredForModeration = jest.fn<
      Promise<unknown>,
      [{ temperature?: number; userPrompt?: string }]
    >();
    const aiService = {
      generateStructuredForModeration,
    } as unknown as AiService;

    const fetchPostMediaAsParts = jest.fn().mockResolvedValue([]);
    const mediaFetcher = {
      fetchPostMediaAsParts,
    } as unknown as AiMediaFetcherService;

    const kv = new Map<string, string>();
    const redisService = {
      set: jest.fn((key: string, value: string) => {
        kv.set(key, value);
        return Promise.resolve();
      }),
      get: jest.fn((key: string) => Promise.resolve(kv.get(key) ?? null)),
      del: jest.fn((key: string) => {
        kv.delete(key);
        return Promise.resolve();
      }),
    } as unknown as RedisService;

    const configService = {
      get: jest.fn((key: string, fallback?: unknown) => {
        if (key === 'ai.postModerationEnabled') {
          return overrides?.enabled ?? true;
        }
        if (key === 'ai.postModerationFailMode') {
          return overrides?.failMode ?? 'FAIL_CLOSED';
        }
        return fallback;
      }),
    } as unknown as ConfigService;

    const service = new PostAiModerationService(
      aiService,
      mediaFetcher,
      redisService,
      configService,
    );

    return {
      service,
      generateStructuredForModeration,
      fetchPostMediaAsParts,
      redisService,
      kv,
    };
  }

  it('cho phép đăng bài khi AI xác nhận nội dung phù hợp tiêu chuẩn cộng đồng', async () => {
    const { service, generateStructuredForModeration } = createService();
    generateStructuredForModeration.mockResolvedValueOnce({
      data: {
        isViolation: false,
        severity: 'LOW',
        categories: [],
        summary: 'Nội dung an toàn',
        explanation: 'Không phát hiện vi phạm.',
      },
      modelName: 'gemini-3.5-flash-lite',
    });

    const result = await service.evaluateSubmission({
      actionType: PostModerationReviewActionType.CREATE,
      content: 'Hôm nay trời Đà Lạt mát mẻ và dễ chịu quá!',
      media: [],
    });

    expect(result).toEqual({ allowed: true });
    const calledArg = generateStructuredForModeration.mock.calls[0]?.[0];
    expect(calledArg?.temperature).toBe(0);
    expect(calledArg?.userPrompt).toContain('<noi_dung_bai_viet>');
  });

  it('chặn bài viết và chuẩn hóa categories/severity khi AI phát hiện vi phạm', async () => {
    const { service, generateStructuredForModeration, fetchPostMediaAsParts } =
      createService();
    fetchPostMediaAsParts.mockResolvedValueOnce([
      { mimeType: 'image/jpeg', data: Buffer.from('img-bytes') },
    ]);
    generateStructuredForModeration.mockResolvedValueOnce({
      data: {
        isViolation: true,
        severity: 'HIGH',
        categories: ['HARASSMENT', 'UNKNOWN_CATEGORY', 'HATE_SPEECH'],
        summary: 'Phát hiện ngôn từ công kích cá nhân',
        explanation: 'Nội dung sử dụng lời lẽ xúc phạm nặng nề.',
      },
      modelName: 'gemini-3.5-flash-lite',
    });

    const result = await service.evaluateSubmission({
      actionType: PostModerationReviewActionType.UPDATE,
      targetPostId: 'post-1',
      content: 'Nội dung công kích',
      media: [
        {
          id: 'm1',
          type: PostMediaType.IMAGE,
          url: 'https://res.cloudinary.com/demo/image/upload/test.jpg',
        },
      ],
    });

    expect(result).toEqual({
      allowed: false,
      severity: PostAiModerationSeverity.HIGH,
      categories: [
        PostAiViolationCategory.HARASSMENT,
        PostAiViolationCategory.HATE_SPEECH,
      ],
      summary: 'Phát hiện ngôn từ công kích cá nhân',
      explanation: 'Nội dung sử dụng lời lẽ xúc phạm nặng nề.',
      aiModel: 'gemini-3.5-flash-lite',
      isTechnicalFallback: false,
    });
  });

  it('chặn mức HIGH với nhóm SAFETY_POLICY khi Gemini kích hoạt bộ lọc an toàn', async () => {
    const { service, generateStructuredForModeration } = createService();
    generateStructuredForModeration.mockRejectedValueOnce(
      new AiProviderError('SAFETY_BLOCKED', 'Blocked by safety'),
    );

    const result = await service.evaluateSubmission({
      actionType: PostModerationReviewActionType.CREATE,
      content: 'Nội dung nhạy cảm nghiêm trọng',
      media: [],
    });

    expect(result).toMatchObject({
      allowed: false,
      severity: PostAiModerationSeverity.HIGH,
      categories: [PostAiViolationCategory.SAFETY_POLICY],
      isTechnicalFallback: false,
    });
  });

  it('chặn mềm (FAIL_CLOSED + AI_UNAVAILABLE) khi AI lỗi kỹ thuật để người dùng gửi Admin', async () => {
    const { service, generateStructuredForModeration } = createService({
      failMode: 'FAIL_CLOSED',
    });
    generateStructuredForModeration.mockRejectedValueOnce(
      new AiProviderError('RATE_LIMITED', '429'),
    );

    const result = await service.evaluateSubmission({
      actionType: PostModerationReviewActionType.SHARE,
      targetPostId: 'post-orig',
      targetPostContext: 'Bài gốc bình thường',
      content: 'Cảm nghĩ khi chia sẻ',
      media: [],
    });

    expect(result).toMatchObject({
      allowed: false,
      severity: PostAiModerationSeverity.MEDIUM,
      categories: [PostAiViolationCategory.AI_UNAVAILABLE],
      summary: 'Hệ thống kiểm duyệt AI đang tạm bận',
      isTechnicalFallback: true,
    });
  });

  it('cho phép đi qua khi FAIL_OPEN hoặc tắt kiểm duyệt AI', async () => {
    const { service: openService, generateStructuredForModeration } =
      createService({ failMode: 'FAIL_OPEN' });
    generateStructuredForModeration.mockRejectedValueOnce(
      new AiProviderError('TIMEOUT', 'Timed out'),
    );

    await expect(
      openService.evaluateSubmission({
        actionType: PostModerationReviewActionType.CREATE,
        content: 'Xin chào Lyora',
        media: [],
      }),
    ).resolves.toEqual({ allowed: true });

    const {
      service: disabledService,
      generateStructuredForModeration: aiDisabledMock,
    } = createService({ enabled: false });
    await expect(
      disabledService.evaluateSubmission({
        actionType: PostModerationReviewActionType.CREATE,
        content: 'Bất kỳ nội dung nào',
        media: [],
      }),
    ).resolves.toEqual({ allowed: true });
    expect(aiDisabledMock).not.toHaveBeenCalled();
  });

  it('lưu snapshot theo reviewToken và chỉ cho phép chính tác giả consume một lần duy nhất', async () => {
    const { service, kv } = createService();
    const authorId = '11111111-1111-4111-8111-111111111111';
    const otherUserId = '22222222-2222-4222-8222-222222222222';

    const { reviewToken, expiresInSeconds } =
      await service.saveBlockedSubmissionSnapshot({
        authorId,
        actionType: PostModerationReviewActionType.CREATE,
        targetPostId: null,
        content: 'Nội dung bị AI giữ lại',
        visibility: PostVisibility.PUBLIC,
        media: [],
        taggedUserIds: null,
        aiSeverity: PostAiModerationSeverity.MEDIUM,
        aiCategories: [PostAiViolationCategory.SPAM_COMMERCIAL],
        aiSummary: 'Nghi ngờ spam',
        aiExplanation: 'Nội dung có dấu hiệu quảng cáo.',
        aiModel: 'gemini-3.5-flash-lite',
        isTechnicalFallback: false,
      });

    expect(expiresInSeconds).toBe(1800);
    expect(kv.has(REDIS_KEYS.postAiBlockToken(reviewToken))).toBe(true);

    // Người khác không thể lấy trộm hay làm mất token của tác giả
    await expect(
      service.consumeBlockedSubmissionSnapshot(reviewToken, otherUserId),
    ).rejects.toThrow(ForbiddenException);
    expect(kv.has(REDIS_KEYS.postAiBlockToken(reviewToken))).toBe(true);

    // Chính tác giả consume thành công và token bị xóa ngay
    const snapshot = await service.consumeBlockedSubmissionSnapshot(
      reviewToken,
      authorId,
    );
    expect(snapshot.content).toBe('Nội dung bị AI giữ lại');
    expect(kv.has(REDIS_KEYS.postAiBlockToken(reviewToken))).toBe(false);

    // Dùng lại token lần 2 bị từ chối
    await expect(
      service.consumeBlockedSubmissionSnapshot(reviewToken, authorId),
    ).rejects.toThrow(BadRequestException);
  });
});
