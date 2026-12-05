import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  REDIS_KEYS,
  REDIS_TTL,
} from '../../../common/constants/redis-keys.constant';
import { RedisService } from '../../../redis/redis.service';
import { PostComment } from '../entities/post-comment.entity';
import { PostReaction } from '../entities/post-reaction.entity';

/** Bài viết ứng viên tối thiểu cần để chấm điểm (không cần load toàn bộ entity). */
export interface FeedCandidate {
  id: string;
  authorId: string;
  createdAt: Date;
  reactionsCount: number;
  commentsCount: number;
  sharesCount: number;
}

/** Tín hiệu cá nhân hóa của người xem, tính một lần cho mỗi lần dựng snapshot. */
export interface FeedViewerSignals {
  viewerId: string;
  friendIds: ReadonlySet<string>;
  /** Số lần người xem đã thả cảm xúc / bình luận bài của từng tác giả (30 ngày gần nhất). */
  authorInteractions: ReadonlyMap<string, number>;
  /** Các bài người xem đã tương tác — giảm điểm để ưu tiên nội dung mới với họ. */
  interactedPostIds: ReadonlySet<string>;
}

export type FeedSnapshotScope = 'all' | 'friends';

interface FeedSnapshot {
  ids: string[];
  builtAt: number;
}

/**
 * Trọng số công thức xếp hạng (giai đoạn 1 — chưa dùng chủ đề AI).
 *
 * score = (1 + engagement) * affinity * interactedPenalty / (ageHours + 2) ^ GRAVITY
 */
export const FEED_RANKING_WEIGHTS = {
  /** Độ "rơi" theo thời gian kiểu Hacker News. Càng lớn bài cũ rơi càng nhanh. */
  GRAVITY: 1.5,
  /** Trọng số từng loại tương tác trong engagement. */
  REACTION: 1,
  COMMENT: 2,
  SHARE: 3,
  /** Hệ số affinity cơ bản cho mọi bài. */
  BASE_AFFINITY: 1,
  /** Cộng thêm nếu tác giả là bạn bè. */
  FRIEND_BONUS: 1,
  /** Cộng thêm theo log(1 + số lần đã tương tác với tác giả). */
  INTERACTION_BONUS: 0.5,
  /** Bài của chính mình (không phải bài mới đăng) — giữ ở mức trung tính. */
  SELF_AFFINITY: 1,
  /** Bài vừa đăng của chính mình được ghim lên đầu trong khoảng thời gian này. */
  SELF_FRESH_HOURS: 1,
  SELF_FRESH_BOOST: 1_000,
  /** Bài người xem đã tương tác rồi bị giảm điểm. */
  INTERACTED_PENALTY: 0.5,
  /** Không cho quá N bài liên tiếp của cùng một tác giả. */
  MAX_CONSECUTIVE_SAME_AUTHOR: 2,
} as const;

/** Giới hạn tập ứng viên khi dựng snapshot. */
export const FEED_CANDIDATE_WINDOW_DAYS = 30;
export const FEED_CANDIDATE_LIMIT = 500;
export const FEED_AFFINITY_WINDOW_DAYS = 30;

export function computeFeedScore(
  post: FeedCandidate,
  viewer: FeedViewerSignals,
  now: number,
): number {
  const w = FEED_RANKING_WEIGHTS;
  const ageHours = Math.max(0, (now - post.createdAt.getTime()) / 3_600_000);
  const engagement = Math.log1p(
    Math.max(0, post.reactionsCount) * w.REACTION +
      Math.max(0, post.commentsCount) * w.COMMENT +
      Math.max(0, post.sharesCount) * w.SHARE,
  );

  const isOwn = post.authorId === viewer.viewerId;
  let affinity: number;
  if (isOwn) {
    affinity = w.SELF_AFFINITY;
  } else {
    affinity = w.BASE_AFFINITY;
    if (viewer.friendIds.has(post.authorId)) {
      affinity += w.FRIEND_BONUS;
    }
    affinity +=
      Math.log1p(viewer.authorInteractions.get(post.authorId) ?? 0) *
      w.INTERACTION_BONUS;
  }

  const penalty = viewer.interactedPostIds.has(post.id)
    ? w.INTERACTED_PENALTY
    : 1;

  let score =
    ((1 + engagement) * affinity * penalty) / Math.pow(ageHours + 2, w.GRAVITY);

  if (isOwn && ageHours < w.SELF_FRESH_HOURS) {
    score += w.SELF_FRESH_BOOST;
  }
  return score;
}

/**
 * Sắp lại danh sách đã xếp hạng sao cho không có quá `maxConsecutive` bài liên tiếp
 * của cùng một tác giả. Bài bị đẩy lùi giữ nguyên thứ tự tương đối.
 */
export function diversifyByAuthor<T extends { authorId: string }>(
  ranked: T[],
  maxConsecutive: number = FEED_RANKING_WEIGHTS.MAX_CONSECUTIVE_SAME_AUTHOR,
): T[] {
  const result: T[] = [];
  const pending = [...ranked];

  while (pending.length > 0) {
    const tail = result.slice(-maxConsecutive);
    const blockedAuthor =
      tail.length === maxConsecutive &&
      tail.every((item) => item.authorId === tail[0].authorId)
        ? tail[0].authorId
        : null;

    const nextIndex =
      blockedAuthor === null
        ? 0
        : pending.findIndex((item) => item.authorId !== blockedAuthor);

    // Chỉ còn bài của cùng một tác giả: chấp nhận nối tiếp.
    const index = nextIndex === -1 ? 0 : nextIndex;
    result.push(pending.splice(index, 1)[0]);
  }
  return result;
}

export function rankFeedCandidates(
  candidates: FeedCandidate[],
  viewer: FeedViewerSignals,
  now: number = Date.now(),
): string[] {
  const scored = candidates
    .map((post) => ({
      id: post.id,
      authorId: post.authorId,
      createdAt: post.createdAt.getTime(),
      score: computeFeedScore(post, viewer, now),
    }))
    .sort((a, b) => b.score - a.score || b.createdAt - a.createdAt);

  return diversifyByAuthor(scored).map((item) => item.id);
}

@Injectable()
export class FeedRankingService {
  private readonly logger = new Logger(FeedRankingService.name);

  constructor(
    @InjectRepository(PostReaction)
    private readonly postReactionRepository: Repository<PostReaction>,
    @InjectRepository(PostComment)
    private readonly postCommentRepository: Repository<PostComment>,
    @Optional()
    private readonly redisService?: RedisService,
  ) {}

  async getSnapshot(
    viewerId: string,
    scope: FeedSnapshotScope,
  ): Promise<string[] | null> {
    if (!this.redisService) return null;
    try {
      const raw = await this.redisService.get(
        REDIS_KEYS.feedSnapshot(viewerId, scope),
      );
      if (!raw) return null;
      const parsed = JSON.parse(raw) as FeedSnapshot;
      return Array.isArray(parsed.ids) ? parsed.ids : null;
    } catch (error) {
      this.logger.warn(
        `Không đọc được snapshot bảng tin: ${(error as Error).message}`,
      );
      return null;
    }
  }

  async saveSnapshot(
    viewerId: string,
    scope: FeedSnapshotScope,
    ids: string[],
  ): Promise<void> {
    if (!this.redisService) return;
    const snapshot: FeedSnapshot = { ids, builtAt: Date.now() };
    await this.redisService.set(
      REDIS_KEYS.feedSnapshot(viewerId, scope),
      JSON.stringify(snapshot),
      REDIS_TTL.FEED_SNAPSHOT_SECONDS,
    );
  }

  /** Xóa snapshot của người dùng, ví dụ khi họ vừa đăng/chia sẻ bài. */
  async invalidate(viewerId: string): Promise<void> {
    if (!this.redisService) return;
    await Promise.all(
      (['all', 'friends'] as FeedSnapshotScope[]).map((scope) =>
        this.redisService!.del(REDIS_KEYS.feedSnapshot(viewerId, scope)),
      ),
    );
  }

  async rank(
    viewerId: string,
    friendIds: string[],
    candidates: FeedCandidate[],
  ): Promise<string[]> {
    if (candidates.length === 0) return [];
    const viewer = await this.loadViewerSignals(viewerId, friendIds);
    return rankFeedCandidates(candidates, viewer);
  }

  private async loadViewerSignals(
    viewerId: string,
    friendIds: string[],
  ): Promise<FeedViewerSignals> {
    const since = new Date(
      Date.now() - FEED_AFFINITY_WINDOW_DAYS * 24 * 3_600_000,
    );

    const [reactionRows, commentRows] = await Promise.all([
      this.postReactionRepository
        .createQueryBuilder('reaction')
        .innerJoin('reaction.post', 'post')
        .select('reaction.postId', 'postId')
        .addSelect('post.authorId', 'authorId')
        .where('reaction.userId = :viewerId', { viewerId })
        .andWhere('reaction.createdAt >= :since', { since })
        .getRawMany<{ postId: string; authorId: string }>(),
      this.postCommentRepository
        .createQueryBuilder('comment')
        .innerJoin('comment.post', 'post')
        .select('comment.postId', 'postId')
        .addSelect('post.authorId', 'authorId')
        .where('comment.authorId = :viewerId', { viewerId })
        .andWhere('comment.createdAt >= :since', { since })
        .getRawMany<{ postId: string; authorId: string }>(),
    ]);

    const authorInteractions = new Map<string, number>();
    const interactedPostIds = new Set<string>();
    for (const row of [...reactionRows, ...commentRows]) {
      interactedPostIds.add(row.postId);
      if (row.authorId === viewerId) continue;
      authorInteractions.set(
        row.authorId,
        (authorInteractions.get(row.authorId) ?? 0) + 1,
      );
    }

    return {
      viewerId,
      friendIds: new Set(friendIds),
      authorInteractions,
      interactedPostIds,
    };
  }
}
