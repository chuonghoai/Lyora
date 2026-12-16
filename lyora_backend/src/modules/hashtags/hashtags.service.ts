import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { EntityManager, In, Repository } from 'typeorm';
import {
  REDIS_KEYS,
  REDIS_TTL,
} from '../../common/constants/redis-keys.constant';
import { PaginationMetaDto } from '../../common/dto/api-response.dto';
import { UserRole } from '../../common/enums/role.enum';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { RedisService } from '../../redis/redis.service';
import { UserBlocksService } from '../blocks/blocks.service';
import { Friendship } from '../friends/entities/friendship.entity';
import { FriendshipStatus } from '../friends/enums/friendship-status.enum';
import { GroupPostApprovalStatus } from '../groups/enums/group.enums';
import { Post } from '../posts/entities/post.entity';
import {
  PostModerationStatus,
  PostVisibility,
} from '../posts/enums/post.enums';
import { User } from '../users/entities/user.entity';
import { FeatureHashtagDto } from './dto/feature-hashtag.dto';
import { AdminHashtagsQueryDto } from './dto/hashtag-query.dto';
import { ModerateHashtagDto } from './dto/moderate-hashtag.dto';
import { CommentMention } from './entities/comment-mention.entity';
import { Hashtag } from './entities/hashtag.entity';
import { PostHashtag } from './entities/post-hashtag.entity';
import { PostMention } from './entities/post-mention.entity';
import { HashtagStatus } from './enums/hashtag-status.enum';
import type {
  AdminHashtagResponse,
  HashtagDetailResponse,
  HashtagSummaryResponse,
  MentionInputItem,
  MentionResponseItem,
  PaginatedAdminHashtags,
} from './interfaces/hashtag.interface';
import {
  cleanHashtagDisplayName,
  extractHashtags,
  foldVietnameseSlug,
  MAX_MENTIONS_PER_COMMENT,
  MAX_MENTIONS_PER_POST,
  normalizeHashtagName,
  validateAndNormalizeMentions,
} from './utils/social-text.util';

const TRENDING_CACHE_LIMITS = [5, 6, 7, 8, 10, 12, 15, 20];

interface RawHashtagCountRow {
  id: string;
  name: string;
  normalizedName: string;
  slug: string;
  status: HashtagStatus;
  isFeatured: boolean;
  postsCount: string | number;
  recentPostsCount?: string | number;
}

interface RawAdminHashtagRow {
  id: string;
  name: string;
  normalizedName: string;
  slug: string;
  status: HashtagStatus;
  isFeatured: boolean;
  moderationReason: string | null;
  moderatedAt: Date | string | null;
  moderatedById: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
  totalPostsCount: string | number;
  publicPostsCount: string | number;
  recent7dPostsCount: string | number;
}

function toCount(value: string | number | null | undefined): number {
  const num = Number(value ?? 0);
  return Number.isFinite(num) ? num : 0;
}

@Injectable()
export class HashtagsService {
  constructor(
    @InjectRepository(Hashtag)
    private readonly hashtagRepository: Repository<Hashtag>,
    @InjectRepository(PostHashtag)
    private readonly postHashtagRepository: Repository<PostHashtag>,
    @InjectRepository(PostMention)
    private readonly postMentionRepository: Repository<PostMention>,
    @InjectRepository(CommentMention)
    private readonly commentMentionRepository: Repository<CommentMention>,
    @InjectRepository(Post)
    private readonly postRepository: Repository<Post>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Friendship)
    private readonly friendshipRepository: Repository<Friendship>,
    @Optional()
    private readonly redisService?: RedisService,
    @Optional()
    private readonly userBlocksService?: UserBlocksService,
  ) {}

  async assertNoBlockedHashtags(content: string): Promise<void> {
    const extracted = extractHashtags(content);
    if (extracted.length === 0) return;

    const normalizedNames = extracted.map((item) => item.normalizedName);
    const blocked = await this.hashtagRepository.find({
      where: {
        normalizedName: In(normalizedNames),
        status: HashtagStatus.BLOCKED,
      },
    });

    if (blocked.length > 0) {
      const blockedTags = blocked.map((item) => `#${item.name}`).join(', ');
      throw new BadRequestException(
        `Không thể sử dụng hashtag đang bị cấm: ${blockedTags}`,
      );
    }
  }

  async getBlockedNormalizedNames(): Promise<Set<string>> {
    const blocked = await this.hashtagRepository.find({
      select: { normalizedName: true },
      where: { status: HashtagStatus.BLOCKED },
    });
    return new Set(blocked.map((item) => item.normalizedName));
  }

  async isHashtagBlocked(rawTag: string): Promise<boolean> {
    const normalized = normalizeHashtagName(rawTag);
    if (!normalized) return false;
    const tag = await this.hashtagRepository.findOne({
      select: { id: true, status: true },
      where: { normalizedName: normalized },
    });
    return tag?.status === HashtagStatus.BLOCKED;
  }

  async syncPostHashtags(
    manager: EntityManager | null,
    postId: string,
    content: string,
  ): Promise<string[]> {
    const hashtagRepo = manager
      ? manager.getRepository(Hashtag)
      : this.hashtagRepository;
    const postHashtagRepo = manager
      ? manager.getRepository(PostHashtag)
      : this.postHashtagRepository;

    const extracted = extractHashtags(content);
    await postHashtagRepo.delete({ postId });

    if (extracted.length === 0) {
      await this.invalidateTrendingCache();
      return [];
    }

    const normalizedNames = extracted.map((item) => item.normalizedName);
    let existing = await hashtagRepo.find({
      where: { normalizedName: In(normalizedNames) },
    });
    const byNormalized = new Map(
      existing.map((item) => [item.normalizedName, item]),
    );

    const missing = extracted.filter(
      (item) => !byNormalized.has(item.normalizedName),
    );
    if (missing.length > 0) {
      await hashtagRepo
        .createQueryBuilder()
        .insert()
        .into(Hashtag)
        .values(
          missing.map((item) => ({
            name: item.name,
            normalizedName: item.normalizedName,
            slug: item.slug,
            status: HashtagStatus.ACTIVE,
            isFeatured: false,
          })),
        )
        .orIgnore()
        .execute();

      existing = await hashtagRepo.find({
        where: { normalizedName: In(normalizedNames) },
      });
      for (const row of existing) {
        byNormalized.set(row.normalizedName, row);
      }
    }

    const linksToInsert = extracted
      .map((item) => byNormalized.get(item.normalizedName))
      .filter((row): row is Hashtag => Boolean(row))
      .map((hashtag) => ({
        postId,
        hashtagId: hashtag.id,
      }));

    if (linksToInsert.length > 0) {
      await postHashtagRepo
        .createQueryBuilder()
        .insert()
        .into(PostHashtag)
        .values(linksToInsert)
        .orIgnore()
        .execute();
    }

    await this.invalidateTrendingCache();
    return extracted.map((item) => item.name);
  }

  async syncPostMentions(
    manager: EntityManager | null,
    postId: string,
    content: string,
    mentions: MentionInputItem[] | undefined,
    actorId: string,
  ): Promise<{ allUserIds: string[]; newlyAddedUserIds: string[] }> {
    const postMentionRepo = manager
      ? manager.getRepository(PostMention)
      : this.postMentionRepository;

    const existingRows = await postMentionRepo.find({
      select: { mentionedUserId: true },
      where: { postId },
    });
    const previousUserIds = new Set(
      existingRows.map((row) => row.mentionedUserId),
    );

    await postMentionRepo.delete({ postId });

    const validMentions = await this.resolveValidMentions(
      manager,
      content,
      mentions,
      actorId,
      MAX_MENTIONS_PER_POST,
    );

    if (validMentions.length === 0) {
      return { allUserIds: [], newlyAddedUserIds: [] };
    }

    await postMentionRepo.save(
      validMentions.map((item) =>
        postMentionRepo.create({
          postId,
          mentionedUserId: item.userId,
          displayName: item.displayName,
          offset: item.offset,
          length: item.length,
        }),
      ),
    );

    const uniqueUserIds = [
      ...new Set(validMentions.map((item) => item.userId)),
    ];
    const newlyAddedUserIds = uniqueUserIds.filter(
      (userId) => !previousUserIds.has(userId),
    );

    return {
      allUserIds: uniqueUserIds,
      newlyAddedUserIds,
    };
  }

  async syncCommentMentions(
    manager: EntityManager | null,
    commentId: string,
    content: string,
    mentions: MentionInputItem[] | undefined,
    actorId: string,
  ): Promise<string[]> {
    const commentMentionRepo = manager
      ? manager.getRepository(CommentMention)
      : this.commentMentionRepository;

    const validMentions = await this.resolveValidMentions(
      manager,
      content,
      mentions,
      actorId,
      MAX_MENTIONS_PER_COMMENT,
    );

    if (validMentions.length === 0) {
      return [];
    }

    await commentMentionRepo.save(
      validMentions.map((item) =>
        commentMentionRepo.create({
          commentId,
          mentionedUserId: item.userId,
          displayName: item.displayName,
          offset: item.offset,
          length: item.length,
        }),
      ),
    );

    return [...new Set(validMentions.map((item) => item.userId))];
  }

  private async resolveValidMentions(
    manager: EntityManager | null,
    content: string,
    mentions: MentionInputItem[] | undefined,
    actorId: string,
    maxCount: number,
  ): Promise<MentionInputItem[]> {
    const normalized = validateAndNormalizeMentions(
      content,
      mentions,
      maxCount,
    );
    if (normalized.length === 0) {
      return [];
    }

    const userRepo = manager
      ? manager.getRepository(User)
      : this.userRepository;
    const friendshipRepo = manager
      ? manager.getRepository(Friendship)
      : this.friendshipRepository;

    const candidateIds = [
      ...new Set(
        normalized
          .map((item) => item.userId)
          .filter((userId) => userId !== actorId),
      ),
    ];
    if (candidateIds.length === 0) {
      return [];
    }

    const activeUsers = await userRepo.find({
      select: { id: true },
      where: {
        id: In(candidateIds),
        isActive: true,
        role: UserRole.CLIENT,
      },
    });
    const activeSet = new Set(activeUsers.map((user) => user.id));
    const activeCandidateIds = candidateIds.filter((id) => activeSet.has(id));
    if (activeCandidateIds.length === 0) {
      return [];
    }

    const [blockedRelations, tableBlockMap] = await Promise.all([
      friendshipRepo
        .createQueryBuilder('friendship')
        .where('friendship.status = :blockedStatus', {
          blockedStatus: FriendshipStatus.BLOCKED,
        })
        .andWhere(
          '((friendship.userId = :actorId AND friendship.friendId IN (:...candidateIds)) OR (friendship.friendId = :actorId AND friendship.userId IN (:...candidateIds)))',
          { actorId, candidateIds: activeCandidateIds },
        )
        .getMany(),
      this.userBlocksService
        ? this.userBlocksService.getBlockMapForPartners(
            actorId,
            activeCandidateIds,
          )
        : Promise.resolve(
            new Map<
              string,
              {
                isBlockedByMe: boolean;
                isBlockedByTarget: boolean;
                isAnyBlocked: boolean;
              }
            >(),
          ),
    ]);

    const blockedIds = new Set(
      blockedRelations.map((rel) =>
        rel.userId === actorId ? rel.friendId : rel.userId,
      ),
    );
    for (const [partnerId, status] of tableBlockMap.entries()) {
      if (status.isAnyBlocked) {
        blockedIds.add(partnerId);
      }
    }

    return normalized.filter(
      (item) => activeSet.has(item.userId) && !blockedIds.has(item.userId),
    );
  }

  async loadHashtagsByPostIds(
    postIds: string[],
  ): Promise<Map<string, string[]>> {
    const result = new Map<string, string[]>();
    if (postIds.length === 0) return result;

    const rows = await this.postHashtagRepository
      .createQueryBuilder('ph')
      .innerJoinAndSelect('ph.hashtag', 'hashtag')
      .where('ph.postId IN (:...postIds)', { postIds })
      .orderBy('ph.createdAt', 'ASC')
      .getMany();

    for (const row of rows) {
      const list = result.get(row.postId) ?? [];
      list.push(row.hashtag.name);
      result.set(row.postId, list);
    }

    return result;
  }

  async loadMentionsByPostIds(
    postIds: string[],
  ): Promise<Map<string, MentionResponseItem[]>> {
    const result = new Map<string, MentionResponseItem[]>();
    if (postIds.length === 0) return result;

    const rows = await this.postMentionRepository
      .createQueryBuilder('pm')
      .leftJoinAndSelect('pm.mentionedUser', 'user')
      .where('pm.postId IN (:...postIds)', { postIds })
      .orderBy('pm.offset', 'ASC')
      .getMany();

    for (const row of rows) {
      const list = result.get(row.postId) ?? [];
      list.push({
        userId: row.mentionedUserId,
        displayName: row.displayName,
        fullName: row.mentionedUser?.fullName ?? row.displayName,
        avatarUrl: row.mentionedUser?.avatarUrl ?? null,
        offset: row.offset,
        length: row.length,
      });
      result.set(row.postId, list);
    }

    return result;
  }

  async loadMentionsByCommentIds(
    commentIds: string[],
  ): Promise<Map<string, MentionResponseItem[]>> {
    const result = new Map<string, MentionResponseItem[]>();
    if (commentIds.length === 0) return result;

    const rows = await this.commentMentionRepository
      .createQueryBuilder('cm')
      .leftJoinAndSelect('cm.mentionedUser', 'user')
      .where('cm.commentId IN (:...commentIds)', { commentIds })
      .orderBy('cm.offset', 'ASC')
      .getMany();

    for (const row of rows) {
      const list = result.get(row.commentId) ?? [];
      list.push({
        userId: row.mentionedUserId,
        displayName: row.displayName,
        fullName: row.mentionedUser?.fullName ?? row.displayName,
        avatarUrl: row.mentionedUser?.avatarUrl ?? null,
        offset: row.offset,
        length: row.length,
      });
      result.set(row.commentId, list);
    }

    return result;
  }

  async getTrendingHashtags(limit = 7): Promise<HashtagSummaryResponse[]> {
    const safeLimit = Math.min(20, Math.max(1, limit));
    const cacheKey = REDIS_KEYS.trendingHashtags(safeLimit);

    if (this.redisService) {
      const cached = await this.redisService.get(cacheKey);
      if (cached) {
        try {
          return JSON.parse(cached) as HashtagSummaryResponse[];
        } catch {
          // Bỏ qua cache lỗi định dạng và truy vấn lại DB
        }
      }
    }

    const recentThreshold = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const rows = await this.hashtagRepository
      .createQueryBuilder('h')
      .leftJoin('post_hashtags', 'ph', 'ph.hashtag_id = h.id')
      .leftJoin(
        Post,
        'p',
        'p.id = ph.post_id AND p."moderationStatus" = :activePostStatus AND p.visibility = :publicVisibility AND (p."groupId" IS NULL OR p."groupApprovalStatus" = :approvedGroupPostStatus) AND p."deletedAt" IS NULL',
        {
          activePostStatus: PostModerationStatus.ACTIVE,
          publicVisibility: PostVisibility.PUBLIC,
          approvedGroupPostStatus: GroupPostApprovalStatus.APPROVED,
        },
      )
      .select('h.id', 'id')
      .addSelect('h.name', 'name')
      .addSelect('h.normalized_name', 'normalizedName')
      .addSelect('h.slug', 'slug')
      .addSelect('h.status', 'status')
      .addSelect('h.is_featured', 'isFeatured')
      .addSelect('COUNT(DISTINCT p.id)', 'postsCount')
      .addSelect(
        'COUNT(DISTINCT CASE WHEN p."createdAt" >= :recentThreshold THEN p.id END)',
        'recentPostsCount',
      )
      .setParameter('recentThreshold', recentThreshold)
      .where('h.status = :activeStatus', { activeStatus: HashtagStatus.ACTIVE })
      .andWhere('h."deletedAt" IS NULL')
      .groupBy('h.id')
      .having('h.is_featured = true OR COUNT(DISTINCT p.id) > 0')
      .orderBy('h.is_featured', 'DESC')
      .addOrderBy('"recentPostsCount"', 'DESC')
      .addOrderBy('"postsCount"', 'DESC')
      .addOrderBy('h."createdAt"', 'DESC')
      .limit(safeLimit)
      .getRawMany<RawHashtagCountRow>();

    const items: HashtagSummaryResponse[] = rows.map((row) => ({
      id: row.id,
      name: row.name,
      normalizedName: row.normalizedName,
      slug: row.slug,
      status: row.status,
      isFeatured: Boolean(row.isFeatured),
      postsCount: toCount(row.postsCount),
      recentPostsCount: toCount(row.recentPostsCount),
    }));

    if (this.redisService) {
      await this.redisService.set(
        cacheKey,
        JSON.stringify(items),
        REDIS_TTL.TRENDING_HASHTAGS_SECONDS,
      );
    }

    return items;
  }

  async suggestHashtags(
    rawQuery?: string,
    limit = 8,
  ): Promise<HashtagSummaryResponse[]> {
    const safeLimit = Math.min(20, Math.max(1, limit));
    const normalizedQuery = normalizeHashtagName(rawQuery ?? '');
    const slugQuery = foldVietnameseSlug(rawQuery?.replace(/^#+/, '') ?? '');

    const qb = this.hashtagRepository
      .createQueryBuilder('h')
      .leftJoin('post_hashtags', 'ph', 'ph.hashtag_id = h.id')
      .leftJoin(
        Post,
        'p',
        'p.id = ph.post_id AND p."moderationStatus" = :activePostStatus AND p.visibility = :publicVisibility AND (p."groupId" IS NULL OR p."groupApprovalStatus" = :approvedGroupPostStatus) AND p."deletedAt" IS NULL',
        {
          activePostStatus: PostModerationStatus.ACTIVE,
          publicVisibility: PostVisibility.PUBLIC,
          approvedGroupPostStatus: GroupPostApprovalStatus.APPROVED,
        },
      )
      .select('h.id', 'id')
      .addSelect('h.name', 'name')
      .addSelect('h.normalized_name', 'normalizedName')
      .addSelect('h.slug', 'slug')
      .addSelect('h.status', 'status')
      .addSelect('h.is_featured', 'isFeatured')
      .addSelect('COUNT(DISTINCT p.id)', 'postsCount')
      .where('h.status = :activeStatus', { activeStatus: HashtagStatus.ACTIVE })
      .andWhere('h."deletedAt" IS NULL');

    if (normalizedQuery) {
      qb.andWhere(
        '(h.normalized_name LIKE :containsPattern OR h.slug LIKE :slugContainsPattern)',
        {
          containsPattern: `%${normalizedQuery}%`,
          slugContainsPattern: `%${slugQuery}%`,
        },
      );
    }

    const rows = await qb
      .groupBy('h.id')
      .having('h.is_featured = true OR COUNT(DISTINCT p.id) > 0')
      .orderBy('h.is_featured', 'DESC')
      .addOrderBy('"postsCount"', 'DESC')
      .addOrderBy('h."createdAt"', 'DESC')
      .limit(safeLimit)
      .getRawMany<RawHashtagCountRow>();

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      normalizedName: row.normalizedName,
      slug: row.slug,
      status: row.status,
      isFeatured: Boolean(row.isFeatured),
      postsCount: toCount(row.postsCount),
    }));
  }

  async getHashtagDetail(rawTag: string): Promise<HashtagDetailResponse> {
    const cleanName = cleanHashtagDisplayName(rawTag);
    const normalizedName = normalizeHashtagName(rawTag);
    if (!normalizedName) {
      throw new BadRequestException('Hashtag không hợp lệ');
    }

    const hashtag = await this.hashtagRepository.findOne({
      where: { normalizedName },
    });

    if (!hashtag) {
      return {
        id: null,
        name: cleanName,
        normalizedName,
        slug: foldVietnameseSlug(normalizedName),
        status: HashtagStatus.ACTIVE,
        isFeatured: false,
        postsCount: 0,
        moderationReason: null,
      };
    }

    if (hashtag.status === HashtagStatus.BLOCKED) {
      return {
        id: hashtag.id,
        name: hashtag.name,
        normalizedName: hashtag.normalizedName,
        slug: hashtag.slug,
        status: hashtag.status,
        isFeatured: false,
        postsCount: 0,
        moderationReason: hashtag.moderationReason ?? null,
      };
    }

    const countRow = await this.postHashtagRepository
      .createQueryBuilder('ph')
      .innerJoin(
        Post,
        'p',
        'p.id = ph.post_id AND p."moderationStatus" = :activePostStatus AND p.visibility = :publicVisibility AND (p."groupId" IS NULL OR p."groupApprovalStatus" = :approvedGroupPostStatus) AND p."deletedAt" IS NULL',
        {
          activePostStatus: PostModerationStatus.ACTIVE,
          publicVisibility: PostVisibility.PUBLIC,
          approvedGroupPostStatus: GroupPostApprovalStatus.APPROVED,
        },
      )
      .select('COUNT(DISTINCT p.id)', 'postsCount')
      .where('ph.hashtagId = :hashtagId', { hashtagId: hashtag.id })
      .getRawOne<{ postsCount?: string | number }>();

    return {
      id: hashtag.id,
      name: hashtag.name,
      normalizedName: hashtag.normalizedName,
      slug: hashtag.slug,
      status: hashtag.status,
      isFeatured: hashtag.isFeatured,
      postsCount: toCount(countRow?.postsCount),
      moderationReason: null,
    };
  }

  async getAdminHashtags(
    query: AdminHashtagsQueryDto,
  ): Promise<PaginatedAdminHashtags> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const recentThreshold = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const filterQb = this.hashtagRepository
      .createQueryBuilder('h')
      .where('h."deletedAt" IS NULL');

    if (query.status && query.status !== 'ALL') {
      filterQb.andWhere('h.status = :status', { status: query.status });
    }
    if (query.featuredOnly === 'true') {
      filterQb.andWhere('h.is_featured = true');
    }
    const keyword = query.search?.trim();
    if (keyword) {
      const normalizedKw = normalizeHashtagName(keyword);
      const slugKw = foldVietnameseSlug(keyword.replace(/^#+/, ''));
      filterQb.andWhere(
        '(h.name ILIKE :rawPattern OR h.normalized_name LIKE :normPattern OR h.slug LIKE :slugPattern)',
        {
          rawPattern: `%${keyword.replace(/^#+/, '')}%`,
          normPattern: `%${normalizedKw}%`,
          slugPattern: `%${slugKw}%`,
        },
      );
    }

    const totalItems = await filterQb.getCount();
    if (totalItems === 0) {
      return {
        items: [],
        meta: new PaginationMetaDto(page, limit, 0),
      };
    }

    const dataQb = this.hashtagRepository
      .createQueryBuilder('h')
      .leftJoin('post_hashtags', 'ph', 'ph.hashtag_id = h.id')
      .leftJoin(Post, 'p', 'p.id = ph.post_id AND p."deletedAt" IS NULL')
      .select('h.id', 'id')
      .addSelect('h.name', 'name')
      .addSelect('h.normalized_name', 'normalizedName')
      .addSelect('h.slug', 'slug')
      .addSelect('h.status', 'status')
      .addSelect('h.is_featured', 'isFeatured')
      .addSelect('h.moderation_reason', 'moderationReason')
      .addSelect('h.moderated_at', 'moderatedAt')
      .addSelect('h.moderated_by_id', 'moderatedById')
      .addSelect('h."createdAt"', 'createdAt')
      .addSelect('h."updatedAt"', 'updatedAt')
      .addSelect('COUNT(DISTINCT p.id)', 'totalPostsCount')
      .addSelect(
        'COUNT(DISTINCT CASE WHEN p."moderationStatus" = :activePostStatus AND p.visibility = :publicVisibility THEN p.id END)',
        'publicPostsCount',
      )
      .addSelect(
        'COUNT(DISTINCT CASE WHEN p."createdAt" >= :recentThreshold THEN p.id END)',
        'recent7dPostsCount',
      )
      .setParameters({
        activePostStatus: PostModerationStatus.ACTIVE,
        publicVisibility: PostVisibility.PUBLIC,
        recentThreshold,
      })
      .where('h."deletedAt" IS NULL');

    if (query.status && query.status !== 'ALL') {
      dataQb.andWhere('h.status = :status', { status: query.status });
    }
    if (query.featuredOnly === 'true') {
      dataQb.andWhere('h.is_featured = true');
    }
    if (keyword) {
      const normalizedKw = normalizeHashtagName(keyword);
      const slugKw = foldVietnameseSlug(keyword.replace(/^#+/, ''));
      dataQb.andWhere(
        '(h.name ILIKE :rawPattern OR h.normalized_name LIKE :normPattern OR h.slug LIKE :slugPattern)',
        {
          rawPattern: `%${keyword.replace(/^#+/, '')}%`,
          normPattern: `%${normalizedKw}%`,
          slugPattern: `%${slugKw}%`,
        },
      );
    }

    dataQb.groupBy('h.id');

    if (query.sort === 'recent_7d_desc') {
      dataQb
        .orderBy('"recent7dPostsCount"', 'DESC')
        .addOrderBy('"totalPostsCount"', 'DESC')
        .addOrderBy('h."createdAt"', 'DESC');
    } else if (query.sort === 'newest') {
      dataQb.orderBy('h."createdAt"', 'DESC');
    } else {
      dataQb
        .orderBy('h.is_featured', 'DESC')
        .addOrderBy('"totalPostsCount"', 'DESC')
        .addOrderBy('h."createdAt"', 'DESC');
    }

    const rows = await dataQb
      .offset((page - 1) * limit)
      .limit(limit)
      .getRawMany<RawAdminHashtagRow>();

    return {
      items: rows.map((row) => this.mapRawAdminHashtag(row)),
      meta: new PaginationMetaDto(page, limit, totalItems),
    };
  }

  async moderateHashtag(
    adminUser: AuthenticatedUser,
    id: string,
    dto: ModerateHashtagDto,
  ): Promise<AdminHashtagResponse> {
    const hashtag = await this.getHashtagOrThrow(id);
    const trimmedReason = dto.reason?.trim() || null;

    if (dto.status === HashtagStatus.BLOCKED && !trimmedReason) {
      throw new BadRequestException(
        'Vui lòng nhập lý do khi cấm sử dụng hashtag',
      );
    }

    hashtag.status = dto.status;
    hashtag.moderationReason = trimmedReason;
    const clearAudit =
      dto.status === HashtagStatus.ACTIVE && trimmedReason === null;
    hashtag.moderatedById = clearAudit ? null : adminUser.id;
    hashtag.moderatedAt = clearAudit ? null : new Date();

    if (dto.status !== HashtagStatus.ACTIVE) {
      hashtag.isFeatured = false;
    }

    await this.hashtagRepository.save(hashtag);
    await this.invalidateTrendingCache();

    return this.getAdminHashtagById(hashtag.id);
  }

  async toggleFeatureHashtag(
    _adminUser: AuthenticatedUser,
    id: string,
    dto: FeatureHashtagDto,
  ): Promise<AdminHashtagResponse> {
    const hashtag = await this.getHashtagOrThrow(id);

    if (dto.isFeatured && hashtag.status !== HashtagStatus.ACTIVE) {
      throw new BadRequestException(
        'Chỉ có thể ghim nổi bật các hashtag đang ở trạng thái hoạt động',
      );
    }

    hashtag.isFeatured = dto.isFeatured;
    await this.hashtagRepository.save(hashtag);
    await this.invalidateTrendingCache();

    return this.getAdminHashtagById(hashtag.id);
  }

  async invalidateTrendingCache(): Promise<void> {
    if (!this.redisService) return;
    await Promise.all(
      TRENDING_CACHE_LIMITS.map((limit) =>
        this.redisService!.del(REDIS_KEYS.trendingHashtags(limit)),
      ),
    );
  }

  private async getHashtagOrThrow(id: string): Promise<Hashtag> {
    if (!isUUID(id, '4')) {
      throw new NotFoundException('Không tìm thấy hashtag');
    }
    const hashtag = await this.hashtagRepository.findOne({ where: { id } });
    if (!hashtag) {
      throw new NotFoundException('Không tìm thấy hashtag');
    }
    return hashtag;
  }

  private async getAdminHashtagById(id: string): Promise<AdminHashtagResponse> {
    const recentThreshold = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const row = await this.hashtagRepository
      .createQueryBuilder('h')
      .leftJoin('post_hashtags', 'ph', 'ph.hashtag_id = h.id')
      .leftJoin(Post, 'p', 'p.id = ph.post_id AND p."deletedAt" IS NULL')
      .select('h.id', 'id')
      .addSelect('h.name', 'name')
      .addSelect('h.normalized_name', 'normalizedName')
      .addSelect('h.slug', 'slug')
      .addSelect('h.status', 'status')
      .addSelect('h.is_featured', 'isFeatured')
      .addSelect('h.moderation_reason', 'moderationReason')
      .addSelect('h.moderated_at', 'moderatedAt')
      .addSelect('h.moderated_by_id', 'moderatedById')
      .addSelect('h."createdAt"', 'createdAt')
      .addSelect('h."updatedAt"', 'updatedAt')
      .addSelect('COUNT(DISTINCT p.id)', 'totalPostsCount')
      .addSelect(
        'COUNT(DISTINCT CASE WHEN p."moderationStatus" = :activePostStatus AND p.visibility = :publicVisibility THEN p.id END)',
        'publicPostsCount',
      )
      .addSelect(
        'COUNT(DISTINCT CASE WHEN p."createdAt" >= :recentThreshold THEN p.id END)',
        'recent7dPostsCount',
      )
      .setParameters({
        activePostStatus: PostModerationStatus.ACTIVE,
        publicVisibility: PostVisibility.PUBLIC,
        recentThreshold,
      })
      .where('h.id = :id', { id })
      .groupBy('h.id')
      .getRawOne<RawAdminHashtagRow>();

    if (!row) {
      throw new NotFoundException('Không tìm thấy hashtag');
    }
    return this.mapRawAdminHashtag(row);
  }

  private mapRawAdminHashtag(row: RawAdminHashtagRow): AdminHashtagResponse {
    return {
      id: row.id,
      name: row.name,
      normalizedName: row.normalizedName,
      slug: row.slug,
      status: row.status,
      isFeatured: Boolean(row.isFeatured),
      moderationReason: row.moderationReason ?? null,
      moderatedAt: row.moderatedAt
        ? new Date(row.moderatedAt).toISOString()
        : null,
      moderatedById: row.moderatedById ?? null,
      totalPostsCount: toCount(row.totalPostsCount),
      publicPostsCount: toCount(row.publicPostsCount),
      recent7dPostsCount: toCount(row.recent7dPostsCount),
      createdAt: new Date(row.createdAt).toISOString(),
      updatedAt: new Date(row.updatedAt).toISOString(),
    };
  }
}
