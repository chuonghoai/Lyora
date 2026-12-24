import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import type { AiUsageLog } from '../../ai/entities/ai-usage-log.entity';
import { AiFeatureType } from '../../ai/enums/ai-telemetry.enums';
import type { AiActivityTarget } from '../../ai/services/ai-usage-recorder.service';
import { PostModerationReview } from '../../posts/entities/post-moderation-review.entity';
import { Post } from '../../posts/entities/post.entity';
import { User } from '../../users/entities/user.entity';
import type { AdminAiActivityTarget } from '../interfaces/admin-ai.interface';

const EXCERPT_LENGTH = 80;

function toExcerpt(content: string | null | undefined): string {
  const text = (content ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return 'Bài viết không có nội dung văn bản';
  return text.length > EXCERPT_LENGTH
    ? `${text.slice(0, EXCERPT_LENGTH)}…`
    : text;
}

/** Đổi đối tượng lưu trong nhật ký AI thành nhãn hiển thị và trạng thái còn mở được hay không. */
@Injectable()
export class AiActivityTargetsService {
  constructor(
    @InjectRepository(Post)
    private readonly postRepository: Repository<Post>,
    @InjectRepository(PostModerationReview)
    private readonly reviewRepository: Repository<PostModerationReview>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async resolve(
    logs: AiUsageLog[],
  ): Promise<Map<string, AdminAiActivityTarget[]>> {
    const rawByLogId = new Map(
      logs.map((log) => [log.id, this.readTargets(log)]),
    );
    const idsOf = (type: AiActivityTarget['type']): string[] => [
      ...new Set(
        [...rawByLogId.values()]
          .flat()
          .flatMap((target) =>
            target.type === type && 'id' in target ? [target.id] : [],
          ),
      ),
    ];
    const postIds = idsOf('POST');
    const reviewIds = idsOf('POST_REVIEW');
    const userIds = idsOf('USER');

    const [posts, reviews, users] = await Promise.all([
      postIds.length > 0
        ? this.postRepository.find({
            where: { id: In(postIds) },
            select: ['id', 'content'],
          })
        : Promise.resolve([]),
      reviewIds.length > 0
        ? this.reviewRepository.find({
            where: { id: In(reviewIds) },
            select: ['id', 'content'],
          })
        : Promise.resolve([]),
      userIds.length > 0
        ? this.userRepository.find({
            where: { id: In(userIds) },
            select: ['id', 'fullName'],
          })
        : Promise.resolve([]),
    ]);
    const labels = {
      POST: new Map(posts.map((p) => [p.id, toExcerpt(p.content)])),
      POST_REVIEW: new Map(reviews.map((r) => [r.id, toExcerpt(r.content)])),
      USER: new Map(users.map((u) => [u.id, u.fullName])),
    };
    const missingLabels = {
      POST: 'Bài viết đã bị xóa',
      POST_REVIEW: 'Yêu cầu duyệt không còn tồn tại',
      USER: 'Tài khoản đã bị xóa',
    };

    const toView = (target: AiActivityTarget): AdminAiActivityTarget => {
      if (!('id' in target)) {
        return {
          type: target.type,
          id: null,
          label:
            target.type === 'AI_SETTINGS'
              ? 'Quản lý tính năng AI'
              : 'Tình trạng hệ thống',
          isAvailable: true,
        };
      }
      const label = labels[target.type].get(target.id);
      return {
        type: target.type,
        id: target.id,
        label: label ?? missingLabels[target.type],
        isAvailable: label !== undefined,
      };
    };

    return new Map(
      [...rawByLogId].map(([logId, targets]) => [logId, targets.map(toView)]),
    );
  }

  /** Bản ghi cũ chưa lưu đối tượng thì suy ra từ tính năng và người thực hiện. */
  private readTargets(log: AiUsageLog): AiActivityTarget[] {
    const stored = log.metadata?.targets;
    if (Array.isArray(stored) && stored.length > 0) {
      return stored as AiActivityTarget[];
    }
    if (log.feature === AiFeatureType.HEALTH_CHECK) {
      return [{ type: 'AI_SETTINGS' }];
    }
    return log.userId && log.feature !== AiFeatureType.POST_TAGGING
      ? [{ type: 'USER', id: log.userId }]
      : [];
  }
}
