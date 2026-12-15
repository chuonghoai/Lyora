import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  REDIS_KEYS,
  REDIS_TTL,
} from '../../../common/constants/redis-keys.constant';
import { RedisService } from '../../../redis/redis.service';
import { AiRuntimeConfigService } from '../../ai/services/ai-runtime-config.service';
import { GroupPostApprovalStatus } from '../../groups/enums/group.enums';
import { PostComment } from '../entities/post-comment.entity';
import { PostFeedback } from '../entities/post-feedback.entity';
import { PostReaction } from '../entities/post-reaction.entity';
import { PostShare } from '../entities/post-share.entity';
import { PostFeedbackType } from '../enums/post.enums';

/** Bài viết ứng viên tối thiểu cần để chấm điểm (không cần load toàn bộ entity). */
export interface FeedCandidate {
  id: string;
  authorId: string;
  createdAt: Date;
  reactionsCount: number;
  commentsCount: number;
  sharesCount: number;
  topics?: string[] | null;
  media?: unknown[] | null;
  taggedUserIds?: string[] | null;
  groupId?: string | null;
  groupApprovalStatus?: GroupPostApprovalStatus | null;
}

/** Tín hiệu cá nhân hóa của người xem, tính một lần cho mỗi lần dựng snapshot. */
export interface FeedViewerSignals {
  viewerId: string;
  friendIds: ReadonlySet<string>;
  /** Số lần người xem đã thả cảm xúc / bình luận / chia sẻ bài của từng tác giả (30 ngày). */
  authorInteractions: ReadonlyMap<string, number>;
  /** Các bài người xem đã tương tác — giảm điểm để ưu tiên nội dung mới với họ. */
  interactedPostIds: ReadonlySet<string>;
  /** Mức quan tâm theo chủ đề, đã chuẩn hóa về [-1, 1] (âm = từng ẩn bài chủ đề đó). */
  interests?: ReadonlyMap<string, number>;
  /** Bài đã hiện trên bảng tin của người xem trong 3 ngày gần nhất. */
  seenPostIds?: ReadonlySet<string>;
  /** Số bài của từng tác giả mà người xem đã bấm ẩn. */
  hiddenAuthorCounts?: ReadonlyMap<string, number>;
}

export type FeedSnapshotScope = 'all' | 'friends';

export interface FeedSnapshot {
  /** Thứ tự xếp hạng của các bài trong cửa sổ ứng viên. */
  ids: string[];
  builtAt: number;
  /** Mốc thời gian (ms): bài cũ hơn mốc này được nối sau phần xếp hạng theo thứ tự mới nhất. */
  olderThan?: number;
  /** Số bài cũ hơn `olderThan` lúc dựng snapshot. */
  olderCount?: number;
}

export interface FeedRankingWeights {
  /** Độ "rơi" theo thời gian kiểu Hacker News. Càng lớn bài cũ rơi càng nhanh. */
  GRAVITY: number;
  /** Trọng số từng loại tương tác trong engagement. */
  REACTION: number;
  COMMENT: number;
  SHARE: number;
  /** Hệ số affinity cơ bản cho mọi bài. */
  BASE_AFFINITY: number;
  /** Cộng thêm nếu tác giả là bạn bè. */
  FRIEND_BONUS: number;
  /** Cộng thêm theo log(1 + số lần đã tương tác với tác giả). */
  INTERACTION_BONUS: number;
  /** Cộng thêm nếu người xem được gắn thẻ trong bài. */
  TAGGED_BONUS: number;
  /** Nhân thêm (1 + INTEREST * mức khớp sở thích). */
  INTEREST: number;
  /** Bài có ảnh/video được nhân hệ số này. */
  MEDIA_BOOST: number;
  /** Bài của chính mình (không phải bài mới đăng) — giữ ở mức trung tính. */
  SELF_AFFINITY: number;
  /** Bài vừa đăng của chính mình được ghim lên đầu trong khoảng thời gian này. */
  SELF_FRESH_HOURS: number;
  SELF_FRESH_BOOST: number;
  /** Hệ số phạt (nhân) cho bài đã tương tác / đã thấy. */
  INTERACTED_PENALTY: number;
  SEEN_PENALTY: number;
  /** Mỗi bài của tác giả đã bị ẩn nhân affinity với hệ số này. */
  HIDDEN_AUTHOR_PENALTY: number;
  /** Không cho quá N bài liên tiếp của cùng một tác giả. */
  MAX_CONSECUTIVE_SAME_AUTHOR: number;
}

/**
 * score = (1 + engagement) * affinity * (1 + INTEREST * I) * media * penalties
 *         / (ageHours + 2) ^ GRAVITY
 */
export const FEED_RANKING_WEIGHTS: FeedRankingWeights = {
  GRAVITY: 1.5,
  REACTION: 1,
  COMMENT: 2,
  SHARE: 3,
  BASE_AFFINITY: 1,
  FRIEND_BONUS: 1,
  INTERACTION_BONUS: 0.5,
  TAGGED_BONUS: 1,
  INTEREST: 1,
  MEDIA_BOOST: 1.1,
  SELF_AFFINITY: 1,
  SELF_FRESH_HOURS: 1,
  SELF_FRESH_BOOST: 1_000,
  INTERACTED_PENALTY: 0.5,
  SEEN_PENALTY: 0.5,
  HIDDEN_AUTHOR_PENALTY: 0.5,
  MAX_CONSECUTIVE_SAME_AUTHOR: 2,
};

/** Giới hạn tập ứng viên khi dựng snapshot. */
export const FEED_CANDIDATE_WINDOW_DAYS = 30;
export const FEED_CANDIDATE_LIMIT = 500;
export const FEED_AFFINITY_WINDOW_DAYS = 30;
/** Trang 1 dựng lại snapshot nếu snapshot cũ hơn ngưỡng này (tải lại trang = bảng tin mới). */
export const FEED_SNAPSHOT_REFRESH_SECONDS = 60;
/** Sở thích phai dần: nhân hệ số này cho mỗi ngày đã qua. */
export const INTEREST_DAILY_DECAY = 0.97;
/** Trọng số sở thích cho từng loại hành động. */
export const INTEREST_ACTION_WEIGHTS = {
  REACTION: 1,
  COMMENT: 2,
  SHARE: 3,
  HIDE: -3,
} as const;
const MAX_SEEN_IDS = 500;

/** Mức khớp sở thích của bài trong [-1, 1]; bài chưa gắn chủ đề = 0. */
export function computeInterestMatch(
  topics: string[] | null | undefined,
  interests: ReadonlyMap<string, number> | undefined,
): number {
  if (!topics || topics.length === 0 || !interests || interests.size === 0) {
    return 0;
  }
  let sum = 0;
  for (const topic of topics) {
    sum += interests.get(topic) ?? 0;
  }
  return Math.max(-1, Math.min(1, sum));
}

export function computeFeedScore(
  post: FeedCandidate,
  viewer: FeedViewerSignals,
  now: number,
  w: FeedRankingWeights = FEED_RANKING_WEIGHTS,
): number {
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
    if (post.taggedUserIds?.includes(viewer.viewerId)) {
      affinity += w.TAGGED_BONUS;
    }
    const hiddenCount = viewer.hiddenAuthorCounts?.get(post.authorId) ?? 0;
    if (hiddenCount > 0) {
      affinity *= Math.pow(w.HIDDEN_AUTHOR_PENALTY, hiddenCount);
    }
  }

  // Giới hạn dưới 0.1 để bài "không hợp gu" chỉ bị đẩy xuống chứ không biến mất.
  const interest = Math.max(
    0.1,
    1 + w.INTEREST * computeInterestMatch(post.topics, viewer.interests),
  );
  const media = post.media && post.media.length > 0 ? w.MEDIA_BOOST : 1;

  let penalty = 1;
  if (viewer.interactedPostIds.has(post.id)) penalty *= w.INTERACTED_PENALTY;
  if (viewer.seenPostIds?.has(post.id)) penalty *= w.SEEN_PENALTY;

  let score =
    ((1 + engagement) * affinity * interest * media * penalty) /
    Math.pow(ageHours + 2, w.GRAVITY);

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
  weights: FeedRankingWeights = FEED_RANKING_WEIGHTS,
): string[] {
  const eligible = candidates.filter(
    (post) =>
      post.groupApprovalStatus !== GroupPostApprovalStatus.REJECTED &&
      post.groupApprovalStatus !== GroupPostApprovalStatus.PENDING,
  );
  const scored = eligible
    .map((post) => ({
      id: post.id,
      authorId: post.authorId,
      createdAt: post.createdAt.getTime(),
      score: computeFeedScore(post, viewer, now, weights),
    }))
    .sort((a, b) => b.score - a.score || b.createdAt - a.createdAt);

  return diversifyByAuthor(scored, weights.MAX_CONSECUTIVE_SAME_AUTHOR).map(
    (item) => item.id,
  );
}

interface InteractionRow {
  postId: string;
  authorId: string;
  topics: string[] | null;
  createdAt: Date | string;
}

/**
 * Hồ sơ sở thích: cộng trọng số hành động cho từng chủ đề của bài đã tương tác,
 * giảm dần theo số ngày đã qua, rồi chuẩn hóa về [-1, 1] theo trị tuyệt đối lớn nhất.
 * Tính lúc dựng snapshot (tối đa 1 lần / phút / người) nên không cần bảng riêng.
 */
export function buildInterestProfile(
  events: Array<{ topics: string[] | null; weight: number; at: Date | string }>,
  now: number = Date.now(),
): Map<string, number> {
  const raw = new Map<string, number>();
  for (const event of events) {
    if (!event.topics || event.topics.length === 0) continue;
    const ageDays = Math.max(
      0,
      (now - new Date(event.at).getTime()) / (24 * 3_600_000),
    );
    const decayed = event.weight * Math.pow(INTEREST_DAILY_DECAY, ageDays);
    for (const topic of event.topics) {
      raw.set(topic, (raw.get(topic) ?? 0) + decayed);
    }
  }

  const maxAbs = Math.max(0, ...[...raw.values()].map((v) => Math.abs(v)));
  const result = new Map<string, number>();
  if (maxAbs === 0) return result;
  for (const [topic, value] of raw) {
    result.set(topic, value / maxAbs);
  }
  return result;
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
    @Optional()
    @InjectRepository(PostShare)
    private readonly postShareRepository?: Repository<PostShare>,
    @Optional()
    @InjectRepository(PostFeedback)
    private readonly postFeedbackRepository?: Repository<PostFeedback>,
    @Optional()
    private readonly configService?: ConfigService,
    @Optional()
    private readonly aiRuntimeConfigService?: AiRuntimeConfigService,
  ) {}

  get isEnabled(): boolean {
    return (
      this.configService?.get<boolean>('feed.rankingEnabled', true) ?? true
    );
  }

  async isRankingEnabled(): Promise<boolean> {
    if (this.aiRuntimeConfigService) {
      const settings = await this.aiRuntimeConfigService.getEffectiveSettings();
      return settings.feedRankingEnabled;
    }
    return this.isEnabled;
  }

  get weights(): FeedRankingWeights {
    const cfg = this.configService?.get<Record<string, number>>('feed.weights');
    if (!cfg) return FEED_RANKING_WEIGHTS;
    return {
      ...FEED_RANKING_WEIGHTS,
      GRAVITY: cfg.gravity ?? FEED_RANKING_WEIGHTS.GRAVITY,
      FRIEND_BONUS: cfg.friendBonus ?? FEED_RANKING_WEIGHTS.FRIEND_BONUS,
      INTERACTION_BONUS:
        cfg.interactionBonus ?? FEED_RANKING_WEIGHTS.INTERACTION_BONUS,
      INTEREST: cfg.interest ?? FEED_RANKING_WEIGHTS.INTEREST,
      SEEN_PENALTY: cfg.seenPenalty ?? FEED_RANKING_WEIGHTS.SEEN_PENALTY,
      INTERACTED_PENALTY:
        cfg.interactedPenalty ?? FEED_RANKING_WEIGHTS.INTERACTED_PENALTY,
    };
  }

  // ---------------------------------------------------------------- snapshot

  async getSnapshot(
    viewerId: string,
    scope: FeedSnapshotScope,
  ): Promise<FeedSnapshot | null> {
    if (!this.redisService) return null;
    try {
      const raw = await this.redisService.get(
        REDIS_KEYS.feedSnapshot(viewerId, scope),
      );
      if (!raw) return null;
      const parsed = JSON.parse(raw) as FeedSnapshot;
      return Array.isArray(parsed.ids)
        ? {
            ids: parsed.ids,
            builtAt: Number(parsed.builtAt) || 0,
            olderThan: Number(parsed.olderThan) || undefined,
            olderCount: Number(parsed.olderCount) || 0,
          }
        : null;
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
    snapshot: FeedSnapshot,
  ): Promise<void> {
    if (!this.redisService) return;
    await this.redisService.set(
      REDIS_KEYS.feedSnapshot(viewerId, scope),
      JSON.stringify(snapshot),
      REDIS_TTL.FEED_SNAPSHOT_SECONDS,
    );
  }

  /** Xóa snapshot của người dùng, ví dụ khi họ vừa đăng/chia sẻ/ẩn bài. */
  async invalidate(viewerId: string): Promise<void> {
    if (!this.redisService) return;
    await Promise.all(
      (['all', 'friends'] as FeedSnapshotScope[]).map((scope) =>
        this.redisService!.del(REDIS_KEYS.feedSnapshot(viewerId, scope)),
      ),
    );
  }

  // -------------------------------------------------------------------- seen

  async getSeenPostIds(viewerId: string): Promise<string[]> {
    if (!this.redisService) return [];
    try {
      const raw = await this.redisService.get(REDIS_KEYS.feedSeen(viewerId));
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? parsed.filter((id): id is string => typeof id === 'string')
        : [];
    } catch {
      return [];
    }
  }

  /** Ghi nhận các bài vừa trả về trên bảng tin (giữ tối đa 500 id gần nhất, 3 ngày). */
  async markSeen(viewerId: string, postIds: string[]): Promise<void> {
    if (!this.redisService || postIds.length === 0) return;
    try {
      const existing = await this.getSeenPostIds(viewerId);
      const merged = [
        ...existing.filter((id) => !postIds.includes(id)),
        ...postIds,
      ].slice(-MAX_SEEN_IDS);
      await this.redisService.set(
        REDIS_KEYS.feedSeen(viewerId),
        JSON.stringify(merged),
        REDIS_TTL.FEED_SEEN_SECONDS,
      );
    } catch (error) {
      this.logger.warn(
        `Không ghi được danh sách bài đã xem: ${(error as Error).message}`,
      );
    }
  }

  // ---------------------------------------------------------------- feedback

  async getHiddenPostIds(viewerId: string): Promise<string[]> {
    if (!this.postFeedbackRepository) return [];
    const rows = await this.postFeedbackRepository.find({
      select: { postId: true },
      where: { userId: viewerId, type: PostFeedbackType.HIDE },
    });
    return rows.map((row) => row.postId);
  }

  async hidePost(viewerId: string, postId: string): Promise<void> {
    if (!this.postFeedbackRepository) return;
    const existing = await this.postFeedbackRepository.findOne({
      where: { userId: viewerId, postId, type: PostFeedbackType.HIDE },
    });
    if (!existing) {
      await this.postFeedbackRepository.save(
        this.postFeedbackRepository.create({
          userId: viewerId,
          postId,
          type: PostFeedbackType.HIDE,
        }),
      );
    }
    await this.invalidate(viewerId);
  }

  async unhidePost(viewerId: string, postId: string): Promise<void> {
    if (!this.postFeedbackRepository) return;
    await this.postFeedbackRepository.delete({
      userId: viewerId,
      postId,
      type: PostFeedbackType.HIDE,
    });
    await this.invalidate(viewerId);
  }

  // ----------------------------------------------------------------- ranking

  async rank(
    viewerId: string,
    friendIds: string[],
    candidates: FeedCandidate[],
  ): Promise<string[]> {
    if (candidates.length === 0) return [];
    const viewer = await this.loadViewerSignals(viewerId, friendIds);
    return rankFeedCandidates(candidates, viewer, Date.now(), this.weights);
  }

  private async loadViewerSignals(
    viewerId: string,
    friendIds: string[],
  ): Promise<FeedViewerSignals> {
    const since = new Date(
      Date.now() - FEED_AFFINITY_WINDOW_DAYS * 24 * 3_600_000,
    );

    const [reactionRows, commentRows, shareRows, hiddenRows, seenIds] =
      await Promise.all([
        this.postReactionRepository
          .createQueryBuilder('reaction')
          .innerJoin('reaction.post', 'post')
          .select('reaction.postId', 'postId')
          .addSelect('post.authorId', 'authorId')
          .addSelect('post.topics', 'topics')
          .addSelect('reaction.createdAt', 'createdAt')
          .where('reaction.userId = :viewerId', { viewerId })
          .andWhere('reaction.createdAt >= :since', { since })
          .getRawMany<InteractionRow>(),
        this.postCommentRepository
          .createQueryBuilder('comment')
          .innerJoin('comment.post', 'post')
          .select('comment.postId', 'postId')
          .addSelect('post.authorId', 'authorId')
          .addSelect('post.topics', 'topics')
          .addSelect('comment.createdAt', 'createdAt')
          .where('comment.authorId = :viewerId', { viewerId })
          .andWhere('comment.createdAt >= :since', { since })
          .getRawMany<InteractionRow>(),
        this.postShareRepository
          ? this.postShareRepository
              .createQueryBuilder('share')
              .innerJoin('share.post', 'post')
              .select('share.postId', 'postId')
              .addSelect('post.authorId', 'authorId')
              .addSelect('post.topics', 'topics')
              .addSelect('share.createdAt', 'createdAt')
              .where('share.userId = :viewerId', { viewerId })
              .andWhere('share.createdAt >= :since', { since })
              .getRawMany<InteractionRow>()
          : Promise.resolve<InteractionRow[]>([]),
        this.postFeedbackRepository
          ? this.postFeedbackRepository
              .createQueryBuilder('feedback')
              .innerJoin('feedback.post', 'post')
              .select('feedback.postId', 'postId')
              .addSelect('post.authorId', 'authorId')
              .addSelect('post.topics', 'topics')
              .addSelect('feedback.createdAt', 'createdAt')
              .where('feedback.userId = :viewerId', { viewerId })
              .andWhere('feedback.type = :hideType', {
                hideType: PostFeedbackType.HIDE,
              })
              .getRawMany<InteractionRow>()
          : Promise.resolve<InteractionRow[]>([]),
        this.getSeenPostIds(viewerId),
      ]);

    const authorInteractions = new Map<string, number>();
    const interactedPostIds = new Set<string>();
    for (const row of [...reactionRows, ...commentRows, ...shareRows]) {
      interactedPostIds.add(row.postId);
      if (row.authorId === viewerId) continue;
      authorInteractions.set(
        row.authorId,
        (authorInteractions.get(row.authorId) ?? 0) + 1,
      );
    }

    const hiddenAuthorCounts = new Map<string, number>();
    for (const row of hiddenRows) {
      hiddenAuthorCounts.set(
        row.authorId,
        (hiddenAuthorCounts.get(row.authorId) ?? 0) + 1,
      );
    }

    const interests = buildInterestProfile([
      ...reactionRows.map((r) => ({
        topics: r.topics,
        weight: INTEREST_ACTION_WEIGHTS.REACTION,
        at: r.createdAt,
      })),
      ...commentRows.map((r) => ({
        topics: r.topics,
        weight: INTEREST_ACTION_WEIGHTS.COMMENT,
        at: r.createdAt,
      })),
      ...shareRows.map((r) => ({
        topics: r.topics,
        weight: INTEREST_ACTION_WEIGHTS.SHARE,
        at: r.createdAt,
      })),
      ...hiddenRows.map((r) => ({
        topics: r.topics,
        weight: INTEREST_ACTION_WEIGHTS.HIDE,
        at: r.createdAt,
      })),
    ]);

    return {
      viewerId,
      friendIds: new Set(friendIds),
      authorInteractions,
      interactedPostIds,
      interests,
      seenPostIds: new Set(seenIds),
      hiddenAuthorCounts,
    };
  }
}
