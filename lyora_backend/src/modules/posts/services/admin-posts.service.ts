import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  NotImplementedException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { Brackets, DataSource, In, Repository } from 'typeorm';
import { PaginationMetaDto } from '../../../common/dto/api-response.dto';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import { ADMIN_ROLES, UserRole } from '../../../common/enums/role.enum';
import { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { Friendship } from '../../friends/entities/friendship.entity';
import { FriendshipStatus } from '../../friends/enums/friendship-status.enum';
import { Group } from '../../groups/entities/group.entity';
import { GroupPostApprovalStatus } from '../../groups/enums/group.enums';
import { HashtagsService } from '../../hashtags/hashtags.service';
import type { MentionResponseItem } from '../../hashtags/interfaces/hashtag.interface';
import { normalizeHashtagName } from '../../hashtags/utils/social-text.util';
import { NotificationType } from '../../notifications/entities/notification.entity';
import { NotificationsService } from '../../notifications/notifications.service';
import { buildAvatarViolation } from '../../users/dto/flag-profile-media-violation.dto';
import { User } from '../../users/entities/user.entity';
import { AdminPostQueryDto } from '../dto/admin-post-query.dto';
import { AdminTopLikedPostsQueryDto } from '../dto/admin-top-liked-posts-query.dto';
import {
  FlagPostViolationDto,
  HidePostModerationDto,
  RemoveModerationReasonDto,
} from '../dto/moderate-post.dto';
import {
  AdminPostAppealsQueryDto,
  RejectPostAppealDto,
} from '../dto/post-appeal.dto';
import {
  AdminPostModerationReviewsQueryDto,
  ApprovePostModerationReviewDto,
  RejectPostModerationReviewDto,
} from '../dto/post-moderation-review.dto';
import { PostAppeal } from '../entities/post-appeal.entity';
import { PostComment } from '../entities/post-comment.entity';
import { PostModerationReview } from '../entities/post-moderation-review.entity';
import { PostReaction } from '../entities/post-reaction.entity';
import { PostShare } from '../entities/post-share.entity';
import { Post } from '../entities/post.entity';
import {
  PostAiModerationSeverity,
  PostAiViolationCategory,
  PostAppealStatus,
  PostMediaType,
  PostModerationReviewActionType,
  PostModerationReviewStatus,
  PostModerationStatus,
  PostReactionType,
  PostShareMode,
  PostTopicsStatus,
  PostVisibility,
} from '../enums/post.enums';
import {
  AdminPostAppealHistoryItemResponse,
  AdminPostAppealItemResponse,
  AdminPostCommentResponse,
  AdminPostDetailResponse,
  AdminPostItemResponse,
  AdminPostModeratorSummary,
  AdminPostStatistics,
  AdminTopLikedPostItemResponse,
  AdminTopLikedPostsResponse,
  PaginatedAdminPostAppealHistory,
  PaginatedAdminPostAppeals,
  PaginatedAdminPosts,
} from '../interfaces/admin-post.interface';
import {
  PostAppealSummaryResponse,
  PostGroupSummaryResponse,
  PostTaggedUserResponse,
  SharedPostPreviewResponse,
} from '../interfaces/post-response.interface';
import {
  ApprovePostModerationReviewResponse,
  PaginatedPostModerationReviews,
  PostModerationReviewItemResponse,
  PostModerationReviewTargetPreview,
} from '../interfaces/post-moderation-review.interface';
import {
  hardDeletePostInTransaction,
  PostsService,
  resolveSharedPostPreview,
} from '../posts.service';
import { FeedRankingService } from './feed-ranking.service';
import { resolveTopicFields } from './post-tagging.service';

interface RawPostStatisticsRow {
  totalPosts?: string | number;
  activePosts?: string | number;
  hiddenPosts?: string | number;
  postsToday?: string | number;
  postsThisMonth?: string | number;
  withMediaCount?: string | number;
  adminPostsCount?: string | number;
  publicCount?: string | number;
  friendsCount?: string | number;
  privateCount?: string | number;
}

function toCount(value: string | number | undefined): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const parsed = parseInt(value, 10);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

function createEmptyReactionBreakdown(): Record<PostReactionType, number> {
  return {
    [PostReactionType.LIKE]: 0,
    [PostReactionType.LOVE]: 0,
    [PostReactionType.HAHA]: 0,
    [PostReactionType.WOW]: 0,
    [PostReactionType.SAD]: 0,
    [PostReactionType.ANGRY]: 0,
  };
}

function summarizePostExcerpt(content: string, isSharedPost = false): string {
  const normalized = content.replace(/\s+/g, ' ').trim();
  if (!normalized) {
    return isSharedPost ? 'bài viết chia sẻ' : 'bài viết đính kèm phương tiện';
  }
  if (normalized.length <= 80) return `"${normalized}"`;
  return `"${normalized.slice(0, 77)}..."`;
}

@Injectable()
export class AdminPostsService {
  private readonly logger = new Logger(AdminPostsService.name);

  constructor(
    @InjectRepository(Post)
    private readonly postRepository: Repository<Post>,
    @InjectRepository(PostReaction)
    private readonly postReactionRepository: Repository<PostReaction>,
    @InjectRepository(PostComment)
    private readonly postCommentRepository: Repository<PostComment>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly notificationsService: NotificationsService,
    @Optional()
    @InjectRepository(PostAppeal)
    private readonly postAppealRepository?: Repository<PostAppeal>,
    @Optional()
    @InjectRepository(PostModerationReview)
    private readonly postModerationReviewRepository?: Repository<PostModerationReview>,
    @Optional()
    @InjectRepository(PostShare)
    private readonly postShareRepository?: Repository<PostShare>,
    @Optional()
    private readonly feedRankingService?: FeedRankingService,
    @Optional()
    private readonly hashtagsService?: HashtagsService,
    @Optional()
    @InjectRepository(Group)
    private readonly groupRepository?: Repository<Group>,
    @Optional()
    private readonly postsService?: PostsService,
  ) {}

  async getStatistics(): Promise<AdminPostStatistics> {
    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    );
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const raw = await this.postRepository
      .createQueryBuilder('post')
      .leftJoin('post.author', 'author')
      .select('COUNT(post.id)', 'totalPosts')
      .addSelect(
        `COUNT(post.id) FILTER (WHERE post.moderationStatus = :activeStatus)`,
        'activePosts',
      )
      .addSelect(
        `COUNT(post.id) FILTER (WHERE post.moderationStatus = :hiddenStatus)`,
        'hiddenPosts',
      )
      .addSelect(
        `COUNT(post.id) FILTER (WHERE post.createdAt >= :startOfToday)`,
        'postsToday',
      )
      .addSelect(
        `COUNT(post.id) FILTER (WHERE post.createdAt >= :startOfMonth)`,
        'postsThisMonth',
      )
      .addSelect(
        `COUNT(post.id) FILTER (WHERE jsonb_array_length(post.media) > 0)`,
        'withMediaCount',
      )
      .addSelect(
        `COUNT(post.id) FILTER (WHERE author.role IN (:...adminRoles))`,
        'adminPostsCount',
      )
      .addSelect(
        `COUNT(post.id) FILTER (WHERE post.visibility = :publicVis)`,
        'publicCount',
      )
      .addSelect(
        `COUNT(post.id) FILTER (WHERE post.visibility = :friendsVis)`,
        'friendsCount',
      )
      .addSelect(
        `COUNT(post.id) FILTER (WHERE post.visibility = :privateVis)`,
        'privateCount',
      )
      .setParameters({
        activeStatus: PostModerationStatus.ACTIVE,
        hiddenStatus: PostModerationStatus.HIDDEN,
        startOfToday: startOfToday.toISOString(),
        startOfMonth: startOfMonth.toISOString(),
        adminRoles: [...ADMIN_ROLES],
        publicVis: PostVisibility.PUBLIC,
        friendsVis: PostVisibility.FRIENDS,
        privateVis: PostVisibility.PRIVATE,
      })
      .getRawOne<RawPostStatisticsRow>();

    let pendingAppealsCount = 0;
    if (this.postAppealRepository) {
      const pendingRaw = await this.postAppealRepository
        .createQueryBuilder('appeal')
        .innerJoin('appeal.post', 'post')
        .select('COUNT(DISTINCT appeal.postId)', 'pendingCount')
        .where('appeal.status = :pendingStatus', {
          pendingStatus: PostAppealStatus.PENDING,
        })
        .andWhere('post.moderationStatus = :hiddenStatus', {
          hiddenStatus: PostModerationStatus.HIDDEN,
        })
        .getRawOne<{ pendingCount?: string | number }>();
      pendingAppealsCount = toCount(pendingRaw?.pendingCount);
    }

    let pendingAiReviewsCount = 0;
    if (this.postModerationReviewRepository) {
      pendingAiReviewsCount = await this.postModerationReviewRepository.count({
        where: { status: PostModerationReviewStatus.PENDING },
      });
    }

    return {
      totalPosts: toCount(raw?.totalPosts),
      activePosts: toCount(raw?.activePosts),
      hiddenPosts: toCount(raw?.hiddenPosts),
      pendingAppealsCount,
      pendingAiReviewsCount,
      postsToday: toCount(raw?.postsToday),
      postsThisMonth: toCount(raw?.postsThisMonth),
      withMediaCount: toCount(raw?.withMediaCount),
      adminPostsCount: toCount(raw?.adminPostsCount),
      visibilityBreakdown: {
        [PostVisibility.PUBLIC]: toCount(raw?.publicCount),
        [PostVisibility.FRIENDS]: toCount(raw?.friendsCount),
        [PostVisibility.PRIVATE]: toCount(raw?.privateCount),
      },
    };
  }

  async getTopLikedPosts(
    query: AdminTopLikedPostsQueryDto,
  ): Promise<AdminTopLikedPostsResponse> {
    const page = query.page ?? 1;
    const limit = Math.min(Math.max(query.limit ?? 10, 1), 50);

    const nowVn = new Date(Date.now() + 7 * 60 * 60 * 1000);
    const defaultMonth = `${nowVn.getUTCFullYear()}-${String(
      nowVn.getUTCMonth() + 1,
    ).padStart(2, '0')}`;
    const targetMonth = query.month?.trim() || defaultMonth;
    const monthMatch = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(targetMonth);
    if (!monthMatch) {
      throw new BadRequestException('Tháng thống kê phải có định dạng YYYY-MM');
    }

    const year = Number(monthMatch[1]);
    const monthIndex = Number(monthMatch[2]) - 1;
    const vnOffsetMs = 7 * 60 * 60 * 1000;
    const startAt = new Date(
      Date.UTC(year, monthIndex, 1, 0, 0, 0) - vnOffsetMs,
    );
    const endAt = new Date(
      Date.UTC(year, monthIndex + 1, 1, 0, 0, 0) - vnOffsetMs,
    );

    const applyBaseFilters = (
      qb: ReturnType<Repository<PostReaction>['createQueryBuilder']>,
    ) => {
      qb.innerJoin(
        Post,
        'post',
        'post.id = pr.postId AND post.deletedAt IS NULL',
      )
        .innerJoin(
          User,
          'author',
          'author.id = post.authorId AND author.deletedAt IS NULL',
        )
        .where('pr.createdAt >= :startAt', { startAt: startAt.toISOString() })
        .andWhere('pr.createdAt < :endAt', { endAt: endAt.toISOString() });

      if (query.reactionType && query.reactionType !== 'ALL') {
        qb.andWhere('pr.type = :reactionType', {
          reactionType: query.reactionType,
        });
      }
      if (query.visibility) {
        qb.andWhere('post.visibility = :visibility', {
          visibility: query.visibility,
        });
      }
      if (query.status && query.status !== 'ALL') {
        qb.andWhere('post.moderationStatus = :status', {
          status: query.status,
        });
      }

      const keyword = query.search?.trim();
      if (keyword) {
        const pattern = `%${keyword}%`;
        qb.andWhere(
          new Brackets((searchScope) => {
            searchScope
              .where('post.content ILIKE :pattern', { pattern })
              .orWhere('author.fullName ILIKE :pattern', { pattern })
              .orWhere('author.email ILIKE :pattern', { pattern });
          }),
        );
      }
      return qb;
    };

    const summaryQb = applyBaseFilters(
      this.postReactionRepository.createQueryBuilder('pr'),
    )
      .select('COUNT(pr.id)', 'totalMonthlyReactions')
      .addSelect('COUNT(DISTINCT post.id)', 'rankedPostsCount');

    const rankedQb = applyBaseFilters(
      this.postReactionRepository.createQueryBuilder('pr'),
    )
      .select('post.id', 'postId')
      .addSelect('COUNT(pr.id)', 'monthlyReactionCount')
      .groupBy('post.id')
      .orderBy('COUNT(pr.id)', 'DESC')
      .addOrderBy('MAX(post.reactionsCount)', 'DESC')
      .addOrderBy('MAX(post.commentsCount)', 'DESC')
      .addOrderBy('MAX(post.createdAt)', 'DESC')
      .offset((page - 1) * limit)
      .limit(limit);

    const [summaryRaw, rankedRows] = await Promise.all([
      summaryQb.getRawOne<{
        totalMonthlyReactions?: string | number;
        rankedPostsCount?: string | number;
      }>(),
      rankedQb.getRawMany<{
        postId: string;
        monthlyReactionCount: string | number;
      }>(),
    ]);

    const totalMonthlyReactions = toCount(summaryRaw?.totalMonthlyReactions);
    const rankedPostsCount = toCount(summaryRaw?.rankedPostsCount);

    if (rankedRows.length === 0) {
      return {
        month: targetMonth,
        summary: {
          totalMonthlyReactions,
          rankedPostsCount,
        },
        items: [],
        meta: new PaginationMetaDto(page, limit, rankedPostsCount),
      };
    }

    const postIds = rankedRows.map((row) => row.postId);

    const breakdownQb = this.postReactionRepository
      .createQueryBuilder('pr')
      .select('pr.postId', 'postId')
      .addSelect('pr.type', 'type')
      .addSelect('COUNT(pr.id)', 'cnt')
      .where('pr.postId IN (:...postIds)', { postIds })
      .andWhere('pr.createdAt >= :startAt', { startAt: startAt.toISOString() })
      .andWhere('pr.createdAt < :endAt', { endAt: endAt.toISOString() });

    if (query.reactionType && query.reactionType !== 'ALL') {
      breakdownQb.andWhere('pr.type = :reactionType', {
        reactionType: query.reactionType,
      });
    }

    const [posts, breakdownRows] = await Promise.all([
      this.postRepository.find({
        where: { id: In(postIds) },
        relations: ['author'],
      }),
      breakdownQb.groupBy('pr.postId').addGroupBy('pr.type').getRawMany<{
        postId: string;
        type: PostReactionType;
        cnt: string | number;
      }>(),
    ]);

    const postMap = new Map<string, Post>();
    for (const post of posts) {
      postMap.set(post.id, post);
    }

    const breakdownMap = new Map<string, Record<PostReactionType, number>>();
    for (const row of breakdownRows) {
      const current =
        breakdownMap.get(row.postId) ?? createEmptyReactionBreakdown();
      current[row.type] = toCount(row.cnt);
      breakdownMap.set(row.postId, current);
    }

    const items: AdminTopLikedPostItemResponse[] = [];
    for (let idx = 0; idx < rankedRows.length; idx += 1) {
      const ranked = rankedRows[idx];
      const post = postMap.get(ranked.postId);
      if (!post) continue;

      const mediaList = Array.isArray(post.media) ? post.media : [];
      const firstImage = mediaList.find((m) => m.type === PostMediaType.IMAGE);
      const thumbnailUrl = firstImage ? firstImage.url : null;

      items.push({
        rank: (page - 1) * limit + idx + 1,
        id: post.id,
        author: {
          id: post.author?.id ?? post.authorId,
          fullName: post.author?.fullName ?? 'Người dùng Lyora',
          email: post.author?.email ?? '',
          avatarUrl: post.author?.avatarUrl ?? null,
          avatarViolation: buildAvatarViolation(post.author),
          role: post.author?.role ?? UserRole.CLIENT,
        },
        content: post.content ?? '',
        visibility: post.visibility,
        moderationStatus: post.moderationStatus,
        mediaCount: mediaList.length,
        thumbnailUrl,
        monthlyReactionCount: toCount(ranked.monthlyReactionCount),
        totalReactionCount: post.reactionsCount ?? 0,
        reactionBreakdown:
          breakdownMap.get(post.id) ?? createEmptyReactionBreakdown(),
        commentCount: post.commentsCount ?? 0,
        shareCount: post.sharesCount ?? 0,
        createdAt: post.createdAt.toISOString(),
      });
    }

    return {
      month: targetMonth,
      summary: {
        totalMonthlyReactions,
        rankedPostsCount,
      },
      items,
      meta: new PaginationMetaDto(page, limit, rankedPostsCount),
    };
  }

  async findAllPaginated(
    query: AdminPostQueryDto,
  ): Promise<PaginatedAdminPosts> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    const qb = this.postRepository
      .createQueryBuilder('post')
      .leftJoinAndSelect('post.author', 'author')
      .andWhere(
        '(post.groupApprovalStatus IS NULL OR post.groupApprovalStatus != :rejectedGroupStatus)',
        { rejectedGroupStatus: GroupPostApprovalStatus.REJECTED },
      );

    if (query.status && query.status !== 'ALL') {
      qb.andWhere('post.moderationStatus = :status', { status: query.status });
    }
    if (query.visibility) {
      qb.andWhere('post.visibility = :visibility', {
        visibility: query.visibility,
      });
    }
    if (query.authorRole) {
      qb.andWhere('author.role = :authorRole', {
        authorRole: query.authorRole,
      });
    }
    if (query.hasMedia === 'true') {
      qb.andWhere('jsonb_array_length(post.media) > 0');
    } else if (query.hasMedia === 'false') {
      qb.andWhere('jsonb_array_length(post.media) = 0');
    }

    const keyword = query.search?.trim();
    if (keyword) {
      const pattern = `%${keyword}%`;
      qb.andWhere(
        new Brackets((searchScope) => {
          searchScope
            .where('post.content ILIKE :pattern', { pattern })
            .orWhere('author.fullName ILIKE :pattern', { pattern })
            .orWhere('author.email ILIKE :pattern', { pattern });
        }),
      );
    }

    const rawHashtagInputs = [
      ...(query.hashtag ? [query.hashtag] : []),
      ...(query.hashtags ?? []),
    ];
    const hashtagKeywords = Array.from(
      new Set(
        rawHashtagInputs
          .map((tag) => normalizeHashtagName(tag))
          .filter((tag) => tag.length > 0),
      ),
    );
    if (hashtagKeywords.length > 0) {
      qb.andWhere(
        `EXISTS (
          SELECT 1
          FROM "post_hashtags" ph
          INNER JOIN "hashtags" hf ON hf."id" = ph."hashtag_id"
          WHERE ph."post_id" = post."id"
            AND hf."normalized_name" IN (:...hashtagKeywords)
            AND hf."deletedAt" IS NULL
        )`,
        { hashtagKeywords },
      );
    }

    const [posts, totalItems] = await qb
      .orderBy('post.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const items = await this.mapToAdminItems(posts);

    return {
      items,
      meta: new PaginationMetaDto(page, limit, totalItems),
    };
  }

  async getModerationReviews(
    query: AdminPostModerationReviewsQueryDto,
  ): Promise<PaginatedPostModerationReviews> {
    if (!this.postModerationReviewRepository) {
      throw new NotImplementedException(
        'Hệ thống hàng chờ duyệt AI hiện chưa sẵn sàng',
      );
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    const qb = this.postModerationReviewRepository
      .createQueryBuilder('review')
      .leftJoinAndSelect('review.author', 'author')
      .leftJoinAndSelect('review.reviewedBy', 'reviewedBy');

    if (query.reviewId) {
      qb.andWhere('review.id = :reviewId', { reviewId: query.reviewId });
    }
    if (query.status && query.status !== 'ALL') {
      qb.andWhere('review.status = :status', { status: query.status });
    }
    if (query.severity) {
      qb.andWhere('review.aiSeverity = :severity', {
        severity: query.severity,
      });
    }
    if (query.actionType) {
      qb.andWhere('review.actionType = :actionType', {
        actionType: query.actionType,
      });
    }

    const keyword = query.search?.trim();
    if (keyword) {
      const pattern = `%${keyword}%`;
      qb.andWhere(
        new Brackets((searchScope) => {
          searchScope
            .where('review.content ILIKE :pattern', { pattern })
            .orWhere('review.aiSummary ILIKE :pattern', { pattern })
            .orWhere('review.aiExplanation ILIKE :pattern', { pattern })
            .orWhere('review.authorNote ILIKE :pattern', { pattern })
            .orWhere('author.fullName ILIKE :pattern', { pattern })
            .orWhere('author.email ILIKE :pattern', { pattern });
        }),
      );
    }

    const [rows, totalItems] = await qb
      .orderBy('review.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const items = await this.mapModerationReviews(rows);
    return {
      items,
      meta: new PaginationMetaDto(page, limit, totalItems),
    };
  }

  async approveModerationReview(
    adminUser: AuthenticatedUser,
    reviewId: string,
    dto?: ApprovePostModerationReviewDto,
  ): Promise<ApprovePostModerationReviewResponse> {
    if (!this.postModerationReviewRepository) {
      throw new NotImplementedException(
        'Hệ thống hàng chờ duyệt AI hiện chưa sẵn sàng',
      );
    }
    if (!isUUID(reviewId, '4')) {
      throw new NotFoundException('Không tìm thấy yêu cầu kiểm duyệt bài viết');
    }

    const adminNote = dto?.adminNote?.trim() || null;

    const result = await this.dataSource.transaction(async (manager) => {
      const reviewRepo = manager.getRepository(PostModerationReview);
      const postRepo = manager.getRepository(Post);
      const shareRepo = manager.getRepository(PostShare);

      const lockedReview = await reviewRepo
        .createQueryBuilder('review')
        .setLock('pessimistic_write')
        .where('review.id = :id', { id: reviewId })
        .getOne();

      if (!lockedReview) {
        throw new NotFoundException(
          'Không tìm thấy yêu cầu kiểm duyệt bài viết',
        );
      }
      if (lockedReview.status !== PostModerationReviewStatus.PENDING) {
        throw new BadRequestException(
          'Yêu cầu kiểm duyệt này đã được xử lý trước đó',
        );
      }

      let publishedPostId: string;
      let sharedTargetAuthorId: string | null = null;
      let newlyMentionedUserIds: string[] = [];

      if (lockedReview.actionType === PostModerationReviewActionType.UPDATE) {
        if (!lockedReview.targetPostId) {
          throw new BadRequestException(
            'Thiếu thông tin bài viết gốc cần cập nhật',
          );
        }
        const targetPost = await postRepo.findOne({
          where: { id: lockedReview.targetPostId },
        });
        if (!targetPost || targetPost.authorId !== lockedReview.authorId) {
          throw new NotFoundException(
            'Bài viết gốc cần cập nhật không còn tồn tại',
          );
        }

        targetPost.content = lockedReview.content;
        targetPost.visibility = lockedReview.visibility;
        targetPost.media = lockedReview.media ?? [];
        targetPost.taggedUserIds = lockedReview.taggedUserIds ?? null;

        const topicFields = resolveTopicFields(
          lockedReview.content,
          targetPost.contentHash,
        );
        if (topicFields) {
          targetPost.contentHash = topicFields.contentHash;
          targetPost.topicsStatus = topicFields.topicsStatus;
          targetPost.topicsAttempts = 0;
        }

        const savedTarget = await postRepo.save(targetPost);
        publishedPostId = savedTarget.id;

        if (this.hashtagsService) {
          await this.hashtagsService.syncPostHashtags(
            manager,
            publishedPostId,
            lockedReview.content,
          );
          const mentionSync = await this.hashtagsService.syncPostMentions(
            manager,
            publishedPostId,
            lockedReview.content,
            lockedReview.mentions ?? [],
            lockedReview.authorId,
          );
          newlyMentionedUserIds = mentionSync.newlyAddedUserIds;
        }
      } else if (
        lockedReview.actionType === PostModerationReviewActionType.SHARE
      ) {
        if (!lockedReview.targetPostId) {
          throw new BadRequestException(
            'Thiếu thông tin bài viết gốc cần chia sẻ',
          );
        }
        const targetPost = await postRepo.findOne({
          where: { id: lockedReview.targetPostId },
        });
        if (
          !targetPost ||
          targetPost.moderationStatus === PostModerationStatus.HIDDEN ||
          targetPost.visibility === PostVisibility.PRIVATE
        ) {
          throw new BadRequestException(
            'Bài viết gốc hiện không còn khả dụng để chia sẻ lên bảng tin',
          );
        }

        sharedTargetAuthorId = targetPost.authorId;
        const fields = resolveTopicFields(lockedReview.content);
        const repostTopics =
          fields?.topicsStatus === PostTopicsStatus.PENDING
            ? fields
            : {
                contentHash: fields?.contentHash ?? null,
                topics: targetPost.topics ?? [],
                topicsStatus:
                  (targetPost.topics ?? []).length > 0
                    ? PostTopicsStatus.DONE
                    : PostTopicsStatus.SKIPPED,
              };

        const savedRepost = await postRepo.save(
          postRepo.create({
            authorId: lockedReview.authorId,
            content: lockedReview.content,
            visibility: lockedReview.visibility,
            media: [],
            sharedPostId: targetPost.id,
            moderationStatus: PostModerationStatus.ACTIVE,
            ...repostTopics,
          }),
        );

        await shareRepo.save(
          shareRepo.create({
            postId: targetPost.id,
            userId: lockedReview.authorId,
            shareMode: PostShareMode.FEED,
            sharedPostCopyId: savedRepost.id,
          }),
        );
        const sharesCount = await shareRepo.count({
          where: { postId: targetPost.id },
        });
        await postRepo.update(targetPost.id, { sharesCount });

        publishedPostId = savedRepost.id;
        if (this.hashtagsService && lockedReview.content.trim().length > 0) {
          await this.hashtagsService.syncPostHashtags(
            manager,
            publishedPostId,
            lockedReview.content,
          );
        }
      } else {
        const createdPost = await postRepo.save(
          postRepo.create({
            authorId: lockedReview.authorId,
            content: lockedReview.content,
            visibility: lockedReview.visibility,
            media: lockedReview.media ?? [],
            taggedUserIds: lockedReview.taggedUserIds ?? null,
            moderationStatus: PostModerationStatus.ACTIVE,
            ...resolveTopicFields(lockedReview.content),
          }),
        );
        publishedPostId = createdPost.id;

        if (this.hashtagsService) {
          await this.hashtagsService.syncPostHashtags(
            manager,
            publishedPostId,
            lockedReview.content,
          );
          const mentionSync = await this.hashtagsService.syncPostMentions(
            manager,
            publishedPostId,
            lockedReview.content,
            lockedReview.mentions ?? [],
            lockedReview.authorId,
          );
          newlyMentionedUserIds = mentionSync.newlyAddedUserIds;
        }
      }

      lockedReview.status = PostModerationReviewStatus.APPROVED;
      lockedReview.publishedPostId = publishedPostId;
      lockedReview.reviewedById = adminUser.id;
      lockedReview.reviewedAt = new Date();
      lockedReview.adminNote = adminNote;
      await reviewRepo.save(lockedReview);

      return {
        reviewId: lockedReview.id,
        authorId: lockedReview.authorId,
        actionType: lockedReview.actionType,
        visibility: lockedReview.visibility,
        content: lockedReview.content,
        publishedPostId,
        sharedTargetAuthorId,
        newlyMentionedUserIds,
      };
    });

    if (this.feedRankingService) {
      try {
        await this.feedRankingService.invalidate(result.authorId);
      } catch (err) {
        this.logger.warn(
          `Không thể xóa snapshot bảng tin sau khi duyệt bài AI: ${(err as Error).message}`,
        );
      }
    }

    const excerpt = summarizePostExcerpt(
      result.content,
      result.actionType === PostModerationReviewActionType.SHARE,
    );
    const approveTitle =
      result.actionType === PostModerationReviewActionType.UPDATE
        ? 'Bản chỉnh sửa bài viết của bạn đã được duyệt và cập nhật'
        : result.actionType === PostModerationReviewActionType.SHARE
          ? 'Bài chia sẻ của bạn đã được duyệt và đăng lên bảng tin'
          : 'Bài viết của bạn đã được duyệt và đăng lên bảng tin';

    try {
      await this.notificationsService.createModerationNotice({
        recipientId: result.authorId,
        actorId: adminUser.id,
        type: NotificationType.POST_AI_REVIEW_APPROVED,
        title: approveTitle,
        description: adminNote
          ? `Quản trị viên đã phê duyệt ${excerpt}. Ghi chú: ${adminNote}`
          : `Quản trị viên đã kiểm duyệt thủ công và cho phép hiển thị ${excerpt}.`,
        targetPath: `/post/${result.publishedPostId}`,
      });

      if (
        result.actionType === PostModerationReviewActionType.SHARE &&
        result.sharedTargetAuthorId &&
        result.sharedTargetAuthorId !== result.authorId
      ) {
        const sharer = await this.userRepository.findOne({
          select: { id: true, fullName: true },
          where: { id: result.authorId },
        });
        const sharerName = sharer?.fullName?.trim() || 'Người dùng Lyora';
        await this.notificationsService.createPostInteractionNotice({
          recipientId: result.sharedTargetAuthorId,
          actorId: result.authorId,
          type: NotificationType.POST_SHARED,
          title: `${sharerName} đã chia sẻ bài viết của bạn lên bảng tin`,
          description: `Nội dung: ${excerpt}`,
          targetPath: `/post/${result.publishedPostId}`,
        });
      }

      if (
        result.newlyMentionedUserIds.length > 0 &&
        result.visibility !== PostVisibility.PRIVATE
      ) {
        let mentionRecipients = result.newlyMentionedUserIds;
        if (result.visibility === PostVisibility.FRIENDS) {
          const friendships = await this.dataSource
            .getRepository(Friendship)
            .find({
              where: [
                {
                  userId: result.authorId,
                  status: FriendshipStatus.ACCEPTED,
                },
                {
                  friendId: result.authorId,
                  status: FriendshipStatus.ACCEPTED,
                },
              ],
            });
          const friendSet = new Set(
            friendships.map((f) =>
              f.userId === result.authorId ? f.friendId : f.userId,
            ),
          );
          mentionRecipients = mentionRecipients.filter((uid) =>
            friendSet.has(uid),
          );
        }

        if (mentionRecipients.length > 0) {
          const author = await this.userRepository.findOne({
            select: { id: true, fullName: true },
            where: { id: result.authorId },
          });
          const actorName = author?.fullName?.trim() || 'Người dùng Lyora';
          await Promise.all(
            mentionRecipients.map((recipientId) =>
              this.notificationsService.createPostInteractionNotice({
                recipientId,
                actorId: result.authorId,
                type: NotificationType.POST_MENTIONED,
                title: `${actorName} đã nhắc đến bạn trong một bài viết`,
                description: `Nội dung: ${excerpt}`,
                targetPath: `/post/${result.publishedPostId}`,
              }),
            ),
          );
        }
      }

      if (
        result.actionType === PostModerationReviewActionType.CREATE &&
        result.visibility !== PostVisibility.PRIVATE &&
        this.postsService
      ) {
        const publishedPost = await this.postRepository.findOne({
          where: { id: result.publishedPostId },
        });
        const author = await this.userRepository.findOne({
          select: { id: true, fullName: true },
          where: { id: result.authorId },
        });
        if (publishedPost) {
          await this.postsService.notifyFollowersAboutNewPost({
            post: publishedPost,
            actorId: result.authorId,
            actorName: author?.fullName?.trim() || 'Người dùng Lyora',
          });
        }
      }
    } catch (err) {
      this.logger.warn(
        `Không thể gửi thông báo duyệt bài AI: ${(err as Error).message}`,
      );
    }

    const hydrated = await this.postModerationReviewRepository.findOne({
      where: { id: result.reviewId },
      relations: { author: true, reviewedBy: true },
    });
    const [mappedReview] = await this.mapModerationReviews(
      hydrated ? [hydrated] : [],
    );

    return {
      review: mappedReview,
      publishedPostId: result.publishedPostId,
    };
  }

  async rejectModerationReview(
    adminUser: AuthenticatedUser,
    reviewId: string,
    dto: RejectPostModerationReviewDto,
  ): Promise<PostModerationReviewItemResponse> {
    if (!this.postModerationReviewRepository) {
      throw new NotImplementedException(
        'Hệ thống hàng chờ duyệt AI hiện chưa sẵn sàng',
      );
    }
    if (!isUUID(reviewId, '4')) {
      throw new NotFoundException('Không tìm thấy yêu cầu kiểm duyệt bài viết');
    }

    const trimmedReason = dto.reason.trim();

    const updated = await this.dataSource.transaction(async (manager) => {
      const reviewRepo = manager.getRepository(PostModerationReview);
      const lockedReview = await reviewRepo
        .createQueryBuilder('review')
        .setLock('pessimistic_write')
        .where('review.id = :id', { id: reviewId })
        .getOne();

      if (!lockedReview) {
        throw new NotFoundException(
          'Không tìm thấy yêu cầu kiểm duyệt bài viết',
        );
      }
      if (lockedReview.status !== PostModerationReviewStatus.PENDING) {
        throw new BadRequestException(
          'Yêu cầu kiểm duyệt này đã được xử lý trước đó',
        );
      }

      lockedReview.status = PostModerationReviewStatus.REJECTED;
      lockedReview.reviewedById = adminUser.id;
      lockedReview.reviewedAt = new Date();
      lockedReview.adminNote = trimmedReason;
      return reviewRepo.save(lockedReview);
    });

    const excerpt = summarizePostExcerpt(
      updated.content,
      updated.actionType === PostModerationReviewActionType.SHARE,
    );
    try {
      await this.notificationsService.createModerationNotice({
        recipientId: updated.authorId,
        actorId: adminUser.id,
        type: NotificationType.POST_AI_REVIEW_REJECTED,
        title: 'Yêu cầu đăng bài viết chưa được phê duyệt',
        description: `Bài viết ${excerpt} chưa đạt tiêu chuẩn cộng đồng. Lý do: ${trimmedReason}`,
        targetPath: '/',
      });
    } catch (err) {
      this.logger.warn(
        `Không thể gửi thông báo từ chối duyệt bài AI: ${(err as Error).message}`,
      );
    }

    const hydrated = await this.postModerationReviewRepository.findOne({
      where: { id: updated.id },
      relations: { author: true, reviewedBy: true },
    });
    const [mappedReview] = await this.mapModerationReviews(
      hydrated ? [hydrated] : [updated],
    );
    return mappedReview;
  }

  private async mapModerationReviews(
    rows: PostModerationReview[],
  ): Promise<PostModerationReviewItemResponse[]> {
    if (rows.length === 0) return [];

    const allTaggedIds = [
      ...new Set(rows.flatMap((row) => row.taggedUserIds ?? [])),
    ];
    const targetPostIds = [
      ...new Set(
        rows
          .map((row) => row.targetPostId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];

    const [taggedUsers, targetPosts] = await Promise.all([
      allTaggedIds.length > 0
        ? this.userRepository.find({
            select: { id: true, fullName: true, avatarUrl: true },
            where: { id: In(allTaggedIds) },
          })
        : Promise.resolve([]),
      targetPostIds.length > 0 && typeof this.postRepository.find === 'function'
        ? this.postRepository.find({
            where: { id: In(targetPostIds) },
          })
        : Promise.resolve([]),
    ]);

    const taggedUserMap = new Map<string, PostTaggedUserResponse>();
    for (const user of taggedUsers) {
      taggedUserMap.set(user.id, {
        id: user.id,
        fullName: user.fullName,
      });
    }

    const targetPostMap = new Map<string, PostModerationReviewTargetPreview>();
    for (const target of targetPosts) {
      targetPostMap.set(target.id, {
        id: target.id,
        content: target.content,
        visibility: target.visibility,
        authorName: target.author?.fullName ?? 'Người dùng Lyora',
        mediaCount: target.media?.length ?? 0,
      });
    }

    return rows.map((row) => ({
      id: row.id,
      actionType: row.actionType ?? PostModerationReviewActionType.CREATE,
      targetPostId: row.targetPostId ?? null,
      targetPostPreview: row.targetPostId
        ? (targetPostMap.get(row.targetPostId) ?? null)
        : null,
      publishedPostId: row.publishedPostId ?? null,
      author: {
        id: row.author?.id ?? row.authorId,
        fullName: row.author?.fullName ?? 'Người dùng Lyora',
        email: row.author?.email ?? '',
        avatarUrl: row.author?.avatarUrl ?? null,
        avatarViolation: buildAvatarViolation(row.author),
        role: row.author?.role ?? UserRole.CLIENT,
      },
      content: row.content,
      visibility: row.visibility,
      media: row.media ?? [],
      taggedUserIds: row.taggedUserIds ?? [],
      taggedUsers: (row.taggedUserIds ?? [])
        .map((id) => taggedUserMap.get(id))
        .filter((u): u is PostTaggedUserResponse => Boolean(u)),
      authorNote: row.authorNote ?? null,
      aiSeverity: row.aiSeverity ?? PostAiModerationSeverity.MEDIUM,
      aiCategories: (row.aiCategories ?? []) as PostAiViolationCategory[],
      aiSummary: row.aiSummary,
      aiExplanation: row.aiExplanation,
      aiModel: row.aiModel ?? null,
      isTechnicalFallback: Boolean(row.isTechnicalFallback),
      status: row.status,
      reviewedBy: row.reviewedBy
        ? {
            id: row.reviewedBy.id,
            fullName: row.reviewedBy.fullName,
            email: row.reviewedBy.email,
          }
        : null,
      reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
      adminNote: row.adminNote ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));
  }

  async findOneDetail(id: string): Promise<AdminPostDetailResponse> {
    const post = await this.getPostOrThrow(id);
    const [baseItem] = await this.mapToAdminItems([post]);

    const [reactions, comments] = await Promise.all([
      this.postReactionRepository.find({ where: { postId: post.id } }),
      this.postCommentRepository.find({
        where: { postId: post.id },
        order: { createdAt: 'ASC' },
      }),
    ]);

    const commentMentionsMap =
      this.hashtagsService && comments.length > 0
        ? await this.hashtagsService.loadMentionsByCommentIds(
            comments.map((cmt) => cmt.id),
          )
        : new Map<string, MentionResponseItem[]>();

    const breakdown = createEmptyReactionBreakdown();
    for (const reaction of reactions) {
      breakdown[reaction.type] = (breakdown[reaction.type] ?? 0) + 1;
    }

    const mappedComments: AdminPostCommentResponse[] = comments.map((cmt) => ({
      id: cmt.id,
      author: {
        id: cmt.author?.id ?? cmt.authorId,
        fullName: cmt.author?.fullName ?? 'Người dùng Lyora',
        email: cmt.author?.email ?? '',
        avatarUrl: cmt.author?.avatarUrl ?? null,
        role: cmt.author?.role ?? UserRole.CLIENT,
      },
      content: cmt.content,
      mentions: commentMentionsMap.get(cmt.id) ?? [],
      media: cmt.media ?? null,
      createdAt: cmt.createdAt.toISOString(),
    }));

    return {
      ...baseItem,
      reactionCount:
        reactions.length > 0 ? reactions.length : baseItem.reactionCount,
      commentCount: mappedComments.length,
      reactionBreakdown: breakdown,
      comments: mappedComments,
    };
  }

  async hidePost(
    adminUser: AuthenticatedUser,
    id: string,
    dto: HidePostModerationDto,
  ): Promise<AdminPostDetailResponse> {
    const post = await this.getPostOrThrow(id);
    const reason = dto.reason.trim();
    const wasAlreadyHidden =
      post.moderationStatus === PostModerationStatus.HIDDEN;

    post.moderationStatus = PostModerationStatus.HIDDEN;
    post.moderationReason = reason;
    post.moderatedAt = new Date();
    post.moderatedById = adminUser.id;

    await this.postRepository.save(post);
    if (this.hashtagsService) {
      await this.hashtagsService.invalidateTrendingCache();
    }

    if (this.postAppealRepository && !wasAlreadyHidden) {
      await this.postAppealRepository.softDelete({ postId: post.id });
    }

    if (post.authorId !== adminUser.id) {
      const excerpt = summarizePostExcerpt(
        post.content,
        Boolean(post.sharedPostId),
      );
      await this.notificationsService.createModerationNotice({
        recipientId: post.authorId,
        actorId: adminUser.id,
        type: NotificationType.POST_HIDDEN,
        title: 'Bài viết của bạn đã bị ẩn bởi Quản trị viên',
        description: `Bài viết ${excerpt} đã bị ẩn do vi phạm tiêu chuẩn cộng đồng. Lý do: ${reason}`,
        targetPath: `/post/${post.id}`,
      });
    }

    return this.findOneDetail(post.id);
  }

  async restorePost(
    adminUser: AuthenticatedUser,
    id: string,
  ): Promise<AdminPostDetailResponse> {
    const post = await this.getPostOrThrow(id);

    post.moderationStatus = PostModerationStatus.ACTIVE;
    post.moderationReason = null;
    post.moderatedAt = new Date();
    post.moderatedById = adminUser.id;

    await this.postRepository.save(post);
    if (this.hashtagsService) {
      await this.hashtagsService.invalidateTrendingCache();
    }

    if (this.postAppealRepository) {
      await this.postAppealRepository.update(
        { postId: post.id, status: PostAppealStatus.PENDING },
        {
          status: PostAppealStatus.RESTORED,
          resolvedById: adminUser.id,
          resolvedAt: new Date(),
        },
      );
    }

    if (post.authorId !== adminUser.id) {
      const excerpt = summarizePostExcerpt(
        post.content,
        Boolean(post.sharedPostId),
      );
      await this.notificationsService.createModerationNotice({
        recipientId: post.authorId,
        actorId: adminUser.id,
        type: NotificationType.POST_RESTORED,
        title: 'Bài viết của bạn đã được khôi phục hiển thị',
        description: `Bài viết ${excerpt} đã được Quản trị viên khôi phục và hiển thị trở lại trên cộng đồng.`,
        targetPath: `/post/${post.id}`,
      });
    }

    return this.findOneDetail(post.id);
  }

  async flagPostViolation(
    adminUser: AuthenticatedUser,
    id: string,
    dto: FlagPostViolationDto,
  ): Promise<AdminPostDetailResponse> {
    const post = await this.getPostOrThrow(id);
    const reason = dto.reason.trim();

    post.isViolationFlagged = true;
    post.violationReason = reason;
    post.violationFlaggedAt = new Date();
    post.violationFlaggedById = adminUser.id;

    await this.postRepository.save(post);

    if (post.authorId !== adminUser.id) {
      const excerpt = summarizePostExcerpt(
        post.content,
        Boolean(post.sharedPostId),
      );
      await this.notificationsService.createModerationNotice({
        recipientId: post.authorId,
        actorId: adminUser.id,
        type: NotificationType.POST_VIOLATION_FLAGGED,
        title: 'Bài viết của bạn bị đánh dấu vi phạm',
        description: `Bài viết ${excerpt} đã bị Quản trị viên đánh dấu vi phạm tiêu chuẩn cộng đồng. Lý do: ${reason}`,
        targetPath: `/post/${post.id}`,
      });
    }

    return this.findOneDetail(post.id);
  }

  async unflagPostViolation(
    _adminUser: AuthenticatedUser,
    id: string,
  ): Promise<AdminPostDetailResponse> {
    const post = await this.getPostOrThrow(id);

    post.isViolationFlagged = false;
    post.violationReason = null;
    post.violationFlaggedAt = null;
    post.violationFlaggedById = null;

    await this.postRepository.save(post);

    return this.findOneDetail(post.id);
  }

  async removePost(
    adminUser: AuthenticatedUser,
    id: string,
    dto?: RemoveModerationReasonDto,
  ): Promise<void> {
    const post = await this.getPostOrThrow(id);
    if (this.postsService) {
      await this.postsService.hardDeletePost(post);
    } else if (typeof this.dataSource?.transaction === 'function') {
      await this.dataSource.transaction(async (manager) => {
        await hardDeletePostInTransaction(manager, post);
      });
      if (this.hashtagsService) {
        await this.hashtagsService.invalidateTrendingCache();
      }
      if (this.feedRankingService) {
        await this.feedRankingService.invalidate(post.authorId);
      }
    } else {
      await this.postRepository.delete({ id: post.id });
    }

    if (post.authorId !== adminUser.id) {
      const excerpt = summarizePostExcerpt(
        post.content,
        Boolean(post.sharedPostId),
      );
      const reasonSuffix = dto?.reason?.trim()
        ? ` Lý do: ${dto.reason.trim()}`
        : '';
      await this.notificationsService.createModerationNotice({
        recipientId: post.authorId,
        actorId: adminUser.id,
        type: NotificationType.POST_REMOVED,
        title: 'Bài viết của bạn đã bị gỡ bỏ',
        description: `Bài viết ${excerpt} đã bị Quản trị viên gỡ bỏ theo quy định tiêu chuẩn cộng đồng.${reasonSuffix}`,
        targetPath: null,
      });
    }
  }

  async removeComment(
    adminUser: AuthenticatedUser,
    postId: string,
    commentId: string,
    dto?: RemoveModerationReasonDto,
  ): Promise<void> {
    if (!isUUID(postId, '4') || !isUUID(commentId, '4')) {
      throw new NotFoundException('Không tìm thấy bình luận cần gỡ');
    }

    const post = await this.getPostOrThrow(postId);
    const comment = await this.postCommentRepository.findOne({
      where: { id: commentId, postId: post.id },
    });

    if (!comment) {
      throw new NotFoundException(
        'Không tìm thấy bình luận trong bài viết này',
      );
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.softDelete(PostComment, comment.id);
      await manager
        .createQueryBuilder()
        .update(Post)
        .set({
          commentsCount: () => 'GREATEST("commentsCount" - 1, 0)',
        })
        .where('id = :postId', { postId: post.id })
        .execute();
    });

    if (comment.authorId !== adminUser.id) {
      const excerpt = summarizePostExcerpt(comment.content);
      const reasonSuffix = dto?.reason?.trim()
        ? ` Lý do: ${dto.reason.trim()}`
        : '';
      await this.notificationsService.createModerationNotice({
        recipientId: comment.authorId,
        actorId: adminUser.id,
        type: NotificationType.COMMENT_REMOVED,
        title: 'Bình luận của bạn đã bị gỡ bỏ',
        description: `Bình luận ${excerpt} đã bị Quản trị viên gỡ bỏ do không phù hợp tiêu chuẩn cộng đồng.${reasonSuffix}`,
        targetPath: `/post/${post.id}`,
      });
    }
  }

  async getAppeals(
    query: AdminPostAppealsQueryDto,
  ): Promise<PaginatedAdminPostAppeals> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    if (!this.postAppealRepository) {
      return { items: [], meta: new PaginationMetaDto(page, limit, 0) };
    }

    const allAppeals = await this.postAppealRepository
      .createQueryBuilder('appeal')
      .innerJoinAndSelect('appeal.post', 'post')
      .leftJoinAndSelect('appeal.appellant', 'appellant')
      .leftJoinAndSelect('appeal.resolvedBy', 'resolvedBy')
      .orderBy('appeal.createdAt', 'DESC')
      .addOrderBy('appeal.id', 'DESC')
      .getMany();

    const groupsByPost = new Map<string, PostAppeal[]>();
    for (const appeal of allAppeals) {
      const list = groupsByPost.get(appeal.postId) ?? [];
      list.push(appeal);
      groupsByPost.set(appeal.postId, list);
    }

    const keyword = query.search?.trim().toLowerCase();
    const statusFilter = query.status ?? 'ALL';

    const filteredGroups = Array.from(groupsByPost.values()).filter((group) => {
      const latest = group[0];
      if (!latest) return false;

      const isPostRestored =
        latest.post?.moderationStatus === PostModerationStatus.ACTIVE ||
        latest.status === PostAppealStatus.RESTORED;
      const isPending =
        !isPostRestored && latest.status === PostAppealStatus.PENDING;
      const isRejectedHidden =
        !isPostRestored && latest.status === PostAppealStatus.REJECTED;

      if (statusFilter === PostAppealStatus.PENDING && !isPending) return false;
      if (statusFilter === PostAppealStatus.RESTORED && !isPostRestored) {
        return false;
      }
      if (statusFilter === PostAppealStatus.REJECTED && !isRejectedHidden) {
        return false;
      }

      if (keyword) {
        const matchesPost = (latest.post?.content ?? '')
          .toLowerCase()
          .includes(keyword);
        const matchesAppellant =
          (latest.appellant?.fullName ?? '').toLowerCase().includes(keyword) ||
          (latest.appellant?.email ?? '').toLowerCase().includes(keyword);
        const matchesAnyRound = group.some(
          (item) =>
            item.reasonCategory.toLowerCase().includes(keyword) ||
            item.reasonDetail.toLowerCase().includes(keyword) ||
            (item.adminEvidence ?? '').toLowerCase().includes(keyword),
        );
        if (!matchesPost && !matchesAppellant && !matchesAnyRound) {
          return false;
        }
      }

      return true;
    });

    filteredGroups.sort((groupA, groupB) => {
      const latestA = groupA[0];
      const latestB = groupB[0];
      const aPending =
        latestA.post?.moderationStatus === PostModerationStatus.HIDDEN &&
        latestA.status === PostAppealStatus.PENDING
          ? 0
          : 1;
      const bPending =
        latestB.post?.moderationStatus === PostModerationStatus.HIDDEN &&
        latestB.status === PostAppealStatus.PENDING
          ? 0
          : 1;
      if (aPending !== bPending) return aPending - bPending;
      return latestB.createdAt.getTime() - latestA.createdAt.getTime();
    });

    const totalItems = filteredGroups.length;
    const offset = (page - 1) * limit;
    const pagedGroups = filteredGroups.slice(offset, offset + limit);
    const sharedPostMap = await this.loadSharedPostMap(
      pagedGroups.map((group) => group[0]?.post),
    );

    return {
      items: pagedGroups.map((group) =>
        this.mapAppealItem(group[0], group, sharedPostMap),
      ),
      meta: new PaginationMetaDto(page, limit, totalItems),
    };
  }

  async getPostAppealsHistory(
    postId: string,
    query: PaginationQueryDto,
  ): Promise<PaginatedAdminPostAppealHistory> {
    const post = await this.getPostOrThrow(postId);
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    if (!this.postAppealRepository) {
      return { items: [], meta: new PaginationMetaDto(page, limit, 0) };
    }

    const [appeals, totalItems] = await this.postAppealRepository.findAndCount({
      where: { postId: post.id },
      relations: { appellant: true, resolvedBy: true },
      order: { createdAt: 'DESC', id: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    const offset = (page - 1) * limit;
    const items: AdminPostAppealHistoryItemResponse[] = appeals.map(
      (appeal, index) => ({
        id: appeal.id,
        postId: appeal.postId,
        roundNumber: Math.max(1, totalItems - (offset + index)),
        appellant: {
          id: appeal.appellant?.id ?? appeal.appellantId,
          fullName: appeal.appellant?.fullName ?? 'Người dùng Lyora',
          email: appeal.appellant?.email ?? '',
          avatarUrl: appeal.appellant?.avatarUrl ?? null,
          role: appeal.appellant?.role ?? UserRole.CLIENT,
        },
        reasonCategory: appeal.reasonCategory,
        reasonDetail: appeal.reasonDetail,
        status: appeal.status,
        adminEvidence: appeal.adminEvidence ?? null,
        resolvedAt: appeal.resolvedAt ? appeal.resolvedAt.toISOString() : null,
        resolvedBy: appeal.resolvedBy
          ? {
              id: appeal.resolvedBy.id,
              fullName: appeal.resolvedBy.fullName,
              email: appeal.resolvedBy.email,
            }
          : null,
        createdAt: appeal.createdAt.toISOString(),
        updatedAt: appeal.updatedAt.toISOString(),
      }),
    );

    return {
      items,
      meta: new PaginationMetaDto(page, limit, totalItems),
    };
  }

  async restoreAppeal(
    adminUser: AuthenticatedUser,
    appealId: string,
  ): Promise<AdminPostAppealItemResponse> {
    const appeal = await this.getAppealOrThrow(appealId);
    if (
      appeal.status === PostAppealStatus.RESTORED &&
      appeal.post?.moderationStatus === PostModerationStatus.ACTIVE
    ) {
      throw new BadRequestException('Khiếu nại này đã được khôi phục trước đó');
    }

    const now = new Date();
    const post = await this.postRepository.findOne({
      where: { id: appeal.postId },
    });
    if (!post) {
      throw new NotFoundException('Bài viết không tồn tại hoặc đã bị xóa');
    }
    if (post.moderationStatus === PostModerationStatus.HIDDEN) {
      post.moderationStatus = PostModerationStatus.ACTIVE;
      post.moderationReason = null;
      post.moderatedAt = now;
      post.moderatedById = adminUser.id;
      await this.postRepository.save(post);
    }

    await this.postAppealRepository!.update(
      { postId: appeal.postId, status: PostAppealStatus.PENDING },
      {
        status: PostAppealStatus.RESTORED,
        resolvedById: adminUser.id,
        resolvedAt: now,
      },
    );
    if (appeal.status !== PostAppealStatus.PENDING) {
      await this.postAppealRepository!.update(appeal.id, {
        status: PostAppealStatus.RESTORED,
        resolvedById: adminUser.id,
        resolvedAt: now,
      });
    }

    if (appeal.appellantId !== adminUser.id) {
      const excerpt = summarizePostExcerpt(
        post?.content ?? appeal.post?.content ?? '',
        Boolean(post?.sharedPostId ?? appeal.post?.sharedPostId),
      );
      await this.notificationsService.createModerationNotice({
        recipientId: appeal.appellantId,
        actorId: adminUser.id,
        type: NotificationType.POST_RESTORED,
        title: 'Khiếu nại được chấp nhận — Bài viết đã được khôi phục',
        description: `Quản trị viên đã xem xét khiếu nại và khôi phục bài viết ${excerpt} hiển thị trở lại trên hồ sơ của bạn.`,
        targetPath: `/post/${appeal.postId}`,
      });
    }

    const [updated, postAppeals] = await Promise.all([
      this.getAppealOrThrow(appeal.id),
      this.postAppealRepository!.find({
        where: { postId: appeal.postId },
        relations: { resolvedBy: true },
        order: { createdAt: 'DESC', id: 'DESC' },
      }),
    ]);
    const sharedPostMap = await this.loadSharedPostMap([updated.post]);
    return this.mapAppealItem(updated, postAppeals, sharedPostMap);
  }

  async rejectAppeal(
    adminUser: AuthenticatedUser,
    appealId: string,
    dto: RejectPostAppealDto,
  ): Promise<AdminPostAppealItemResponse> {
    const appeal = await this.getAppealOrThrow(appealId);
    if (appeal.status !== PostAppealStatus.PENDING) {
      throw new BadRequestException('Khiếu nại này đã được xử lý trước đó');
    }

    const now = new Date();
    const evidence = dto.evidence.trim();

    appeal.status = PostAppealStatus.REJECTED;
    appeal.adminEvidence = evidence;
    appeal.resolvedById = adminUser.id;
    appeal.resolvedAt = now;

    await this.postAppealRepository!.save(appeal);

    if (appeal.appellantId !== adminUser.id) {
      const excerpt = summarizePostExcerpt(
        appeal.post?.content ?? '',
        Boolean(appeal.post?.sharedPostId),
      );
      await this.notificationsService.createModerationNotice({
        recipientId: appeal.appellantId,
        actorId: adminUser.id,
        type: NotificationType.POST_APPEAL_REJECTED,
        title: 'Quản trị viên đã phản hồi minh chứng cho khiếu nại của bạn',
        description: `Bài viết ${excerpt} vẫn tiếp tục bị ẩn. Minh chứng từ Quản trị viên: ${evidence}`,
        targetPath: `/post/${appeal.postId}`,
      });
    }

    const [updated, postAppeals] = await Promise.all([
      this.getAppealOrThrow(appeal.id),
      this.postAppealRepository!.find({
        where: { postId: appeal.postId },
        relations: { resolvedBy: true },
        order: { createdAt: 'DESC', id: 'DESC' },
      }),
    ]);
    const sharedPostMap = await this.loadSharedPostMap([updated.post]);
    return this.mapAppealItem(updated, postAppeals, sharedPostMap);
  }

  private async getAppealOrThrow(appealId: string): Promise<PostAppeal> {
    if (!this.postAppealRepository || !isUUID(appealId, '4')) {
      throw new NotFoundException('Không tìm thấy khiếu nại bài viết');
    }
    const appeal = await this.postAppealRepository.findOne({
      where: { id: appealId },
      relations: { post: true, appellant: true, resolvedBy: true },
    });
    if (!appeal) {
      throw new NotFoundException('Không tìm thấy khiếu nại bài viết');
    }
    return appeal;
  }

  private mapAppealSummary(appeal: PostAppeal): PostAppealSummaryResponse {
    return {
      id: appeal.id,
      status: appeal.status,
      reasonCategory: appeal.reasonCategory,
      reasonDetail: appeal.reasonDetail,
      adminEvidence: appeal.adminEvidence ?? null,
      createdAt: appeal.createdAt.toISOString(),
      resolvedAt: appeal.resolvedAt ? appeal.resolvedAt.toISOString() : null,
      resolvedBy: appeal.resolvedBy
        ? {
            id: appeal.resolvedBy.id,
            fullName: appeal.resolvedBy.fullName,
          }
        : null,
    };
  }

  private mapAppealItem(
    appeal: PostAppeal,
    postAppeals?: PostAppeal[],
    sharedPostMap?: Map<string, SharedPostPreviewResponse>,
  ): AdminPostAppealItemResponse {
    const group =
      postAppeals && postAppeals.length > 0 ? postAppeals : [appeal];
    const sharedPostId = appeal.post?.sharedPostId ?? null;

    return {
      id: appeal.id,
      postId: appeal.postId,
      post: {
        id: appeal.post?.id ?? appeal.postId,
        content: appeal.post?.content ?? '',
        visibility: appeal.post?.visibility ?? PostVisibility.PUBLIC,
        media: appeal.post?.media ?? [],
        sharedPostId,
        sharedPost: sharedPostId
          ? (sharedPostMap?.get(sharedPostId) ?? {
              id: sharedPostId,
              isUnavailable: true,
            })
          : null,
        moderationStatus:
          appeal.post?.moderationStatus ?? PostModerationStatus.HIDDEN,
        moderationReason: appeal.post?.moderationReason ?? null,
        moderatedAt: appeal.post?.moderatedAt
          ? appeal.post.moderatedAt.toISOString()
          : null,
        createdAt: appeal.post?.createdAt
          ? appeal.post.createdAt.toISOString()
          : appeal.createdAt.toISOString(),
      },
      appellant: {
        id: appeal.appellant?.id ?? appeal.appellantId,
        fullName: appeal.appellant?.fullName ?? 'Người dùng Lyora',
        email: appeal.appellant?.email ?? '',
        avatarUrl: appeal.appellant?.avatarUrl ?? null,
        role: appeal.appellant?.role ?? UserRole.CLIENT,
      },
      reasonCategory: appeal.reasonCategory,
      reasonDetail: appeal.reasonDetail,
      status: appeal.status,
      adminEvidence: appeal.adminEvidence ?? null,
      resolvedAt: appeal.resolvedAt ? appeal.resolvedAt.toISOString() : null,
      resolvedBy: appeal.resolvedBy
        ? {
            id: appeal.resolvedBy.id,
            fullName: appeal.resolvedBy.fullName,
            email: appeal.resolvedBy.email,
          }
        : null,
      totalAppealsCount: group.length,
      hasEvidence: group.some((item) => Boolean(item.adminEvidence?.trim())),
      recentAppeals: group
        .slice(0, 2)
        .map((item) => this.mapAppealSummary(item)),
      createdAt: appeal.createdAt.toISOString(),
      updatedAt: appeal.updatedAt.toISOString(),
    };
  }

  private async getPostOrThrow(id: string): Promise<Post> {
    if (!isUUID(id, '4')) {
      throw new NotFoundException('Bài viết không tồn tại hoặc đã bị xóa');
    }
    const post = await this.postRepository.findOne({ where: { id } });
    if (!post) {
      throw new NotFoundException('Bài viết không tồn tại hoặc đã bị xóa');
    }
    return post;
  }

  private async loadSharedPostMap(
    posts: Array<Post | null | undefined>,
  ): Promise<Map<string, SharedPostPreviewResponse>> {
    const sharedPostIds = [
      ...new Set(
        posts
          .map((post) => post?.sharedPostId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];

    const sharedPostMap = new Map<string, SharedPostPreviewResponse>();
    if (
      sharedPostIds.length === 0 ||
      typeof this.postRepository.find !== 'function'
    ) {
      return sharedPostMap;
    }

    const loadedSharedPosts = await this.postRepository.find({
      where: { id: In(sharedPostIds) },
    });

    for (const orig of loadedSharedPosts) {
      sharedPostMap.set(orig.id, {
        id: orig.id,
        isUnavailable: false,
        author: {
          id: orig.author?.id ?? orig.authorId,
          fullName: orig.author?.fullName ?? 'Người dùng Lyora',
          email: orig.author?.email,
          avatarUrl: orig.author?.avatarUrl ?? null,
          avatarViolation: buildAvatarViolation(orig.author),
        },
        content: orig.content,
        visibility: orig.visibility,
        media: orig.media ?? [],
        moderationStatus: orig.moderationStatus ?? PostModerationStatus.ACTIVE,
        createdAt: orig.createdAt.toISOString(),
      });
    }

    return sharedPostMap;
  }

  private async mapToAdminItems(
    posts: Post[],
  ): Promise<AdminPostItemResponse[]> {
    if (posts.length === 0) return [];

    const postIds = posts.map((post) => post.id);
    const moderatorIds = [
      ...new Set(
        posts
          .map((post) => post.moderatedById)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const groupIds = [
      ...new Set(
        posts
          .map((post) => post.groupId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];

    const [
      reactions,
      comments,
      moderators,
      sharedPostMap,
      hashtagsByPost,
      mentionsByPost,
      loadedGroups,
    ] = await Promise.all([
      this.postReactionRepository.find({
        select: { id: true, postId: true },
        where: { postId: In(postIds) },
      }),
      this.postCommentRepository.find({
        select: { id: true, postId: true },
        where: { postId: In(postIds) },
      }),
      moderatorIds.length > 0
        ? this.userRepository.find({
            select: { id: true, fullName: true, email: true },
            where: { id: In(moderatorIds) },
          })
        : Promise.resolve([]),
      this.loadSharedPostMap(posts),
      this.hashtagsService
        ? this.hashtagsService.loadHashtagsByPostIds(postIds)
        : Promise.resolve(new Map<string, string[]>()),
      this.hashtagsService
        ? this.hashtagsService.loadMentionsByPostIds(postIds)
        : Promise.resolve(new Map<string, MentionResponseItem[]>()),
      this.groupRepository && groupIds.length > 0
        ? this.groupRepository.find({
            select: { id: true, name: true, avatarUrl: true, privacy: true },
            where: { id: In(groupIds) },
          })
        : Promise.resolve([]),
    ]);

    const groupSummaryMap = new Map<string, PostGroupSummaryResponse>(
      loadedGroups.map((group) => [
        group.id,
        {
          id: group.id,
          name: group.name,
          avatarUrl: group.avatarUrl ?? null,
          privacy: group.privacy,
        },
      ]),
    );

    const reactionCountMap = new Map<string, number>();
    for (const reaction of reactions) {
      reactionCountMap.set(
        reaction.postId,
        (reactionCountMap.get(reaction.postId) ?? 0) + 1,
      );
    }

    const commentCountMap = new Map<string, number>();
    for (const comment of comments) {
      commentCountMap.set(
        comment.postId,
        (commentCountMap.get(comment.postId) ?? 0) + 1,
      );
    }

    const moderatorMap = new Map<string, AdminPostModeratorSummary>();
    for (const mod of moderators) {
      moderatorMap.set(mod.id, {
        id: mod.id,
        fullName: mod.fullName,
        email: mod.email,
      });
    }

    return posts.map((post) => {
      const resolvedSharedPost = resolveSharedPostPreview(post, sharedPostMap);
      return {
        id: post.id,
        author: {
          id: post.author.id,
          fullName: post.author.fullName,
          email: post.author.email,
          avatarUrl: post.author.avatarUrl ?? null,
          avatarViolation: buildAvatarViolation(post.author),
          role: post.author.role ?? UserRole.CLIENT,
        },
        content: post.content,
        hashtags: hashtagsByPost.get(post.id) ?? [],
        mentions: mentionsByPost.get(post.id) ?? [],
        visibility: post.visibility,
        media: post.media ?? [],
        taggedUserIds: post.taggedUserIds ?? [],
        group: post.groupId
          ? (groupSummaryMap.get(post.groupId) ?? null)
          : null,
        groupApprovalStatus: post.groupApprovalStatus ?? null,
        sharedPostId: post.sharedPostId ?? null,
        sharedPost: resolvedSharedPost,
        isSharedPostUnavailable: Boolean(resolvedSharedPost?.isUnavailable),
        moderationStatus: post.moderationStatus ?? PostModerationStatus.ACTIVE,
        moderationReason: post.moderationReason ?? null,
        moderatedAt: post.moderatedAt ? post.moderatedAt.toISOString() : null,
        moderatedBy: post.moderatedById
          ? (moderatorMap.get(post.moderatedById) ?? null)
          : null,
        violationFlag:
          post.isViolationFlagged && post.violationReason
            ? {
                reason: post.violationReason,
                flaggedAt: post.violationFlaggedAt
                  ? post.violationFlaggedAt.toISOString()
                  : null,
              }
            : null,
        reactionCount: reactionCountMap.get(post.id) ?? post.reactionsCount,
        commentCount: commentCountMap.get(post.id) ?? post.commentsCount,
        shareCount: post.sharesCount,
        createdAt: post.createdAt.toISOString(),
        updatedAt: post.updatedAt.toISOString(),
      };
    });
  }
}
