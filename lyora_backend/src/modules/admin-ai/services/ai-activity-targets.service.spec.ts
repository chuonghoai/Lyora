import type { Repository } from 'typeorm';
import type { AiUsageLog } from '../../ai/entities/ai-usage-log.entity';
import {
  AiFeatureType,
  AiUsageStatus,
} from '../../ai/enums/ai-telemetry.enums';
import { AiUsageRecorderService } from '../../ai/services/ai-usage-recorder.service';
import type { PostModerationReview } from '../../posts/entities/post-moderation-review.entity';
import type { Post } from '../../posts/entities/post.entity';
import type { User } from '../../users/entities/user.entity';
import { AiActivityTargetsService } from './ai-activity-targets.service';

const repo = <T>(rows: unknown[]) =>
  ({ find: jest.fn().mockResolvedValue(rows) }) as unknown as Repository<
    T & object
  >;

describe('AiActivityTargetsService', () => {
  it('gắn nhãn, đánh dấu nội dung đã xóa và suy ra đối tượng cho bản ghi cũ', async () => {
    const service = new AiActivityTargetsService(
      repo<Post>([{ id: 'p1', content: '  Xin   chào ' }]),
      repo<PostModerationReview>([]),
      repo<User>([{ id: 'u1', fullName: 'An' }]),
    );
    const result = await service.resolve([
      {
        id: 'l1',
        feature: AiFeatureType.POST_TAGGING,
        metadata: {
          targets: [
            { type: 'POST', id: 'p1' },
            { type: 'POST', id: 'p2' },
          ],
        },
      },
      {
        id: 'l2',
        feature: AiFeatureType.AI_CHAT,
        userId: 'u1',
        metadata: {},
      },
      { id: 'l3', feature: AiFeatureType.HEALTH_CHECK, metadata: {} },
    ] as unknown as AiUsageLog[]);

    expect(result.get('l1')).toEqual([
      { type: 'POST', id: 'p1', label: 'Xin chào', isAvailable: true },
      {
        type: 'POST',
        id: 'p2',
        label: 'Bài viết đã bị xóa',
        isAvailable: false,
      },
    ]);
    expect(result.get('l2')?.[0]).toMatchObject({ type: 'USER', label: 'An' });
    expect(result.get('l3')?.[0].type).toBe('AI_SETTINGS');
  });
});

describe('AiUsageRecorderService.linkTargets', () => {
  it('đợi bản ghi đang lưu dở rồi mới gắn bài viết vừa tạo', async () => {
    let stored: Partial<AiUsageLog> | null = null;
    const repository = {
      create: (value: Partial<AiUsageLog>) => value,
      save: async (value: Partial<AiUsageLog>) => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        stored = value;
        return value;
      },
      findOne: () => Promise.resolve(stored),
    } as unknown as Repository<AiUsageLog>;
    const recorder = new AiUsageRecorderService(repository);

    void recorder.record({
      id: 'log-1',
      feature: AiFeatureType.POST_MODERATION,
      status: AiUsageStatus.SUCCESS,
      metadata: { allowed: true },
      targets: [{ type: 'USER', id: 'u1' }],
    });
    await recorder.linkTargets('log-1', [{ type: 'POST', id: 'p1' }]);

    expect(stored).toMatchObject({
      id: 'log-1',
      metadata: { allowed: true, targets: [{ type: 'POST', id: 'p1' }] },
    });
  });
});
