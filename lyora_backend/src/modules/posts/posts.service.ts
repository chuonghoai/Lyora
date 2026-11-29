import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  NotImplementedException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import {
  Brackets,
  DataSource,
  EntityManager,
  In,
  IsNull,
  Repository,
} from 'typeorm';
import { PaginationMetaDto } from '../../common/dto/api-response.dto';
import { UserRole } from '../../common/enums/role.enum';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { Friendship } from '../friends/entities/friendship.entity';
import { FriendshipStatus } from '../friends/enums/friendship-status.enum';
import { NotificationType } from '../notifications/entities/notification.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { buildAvatarViolation } from '../users/dto/flag-profile-media-violation.dto';
import { User } from '../users/entities/user.entity';
import { CreatePostCommentDto } from './dto/create-post-comment.dto';
import { CreatePostDto } from './dto/create-post.dto';
import { CreatePostAppealDto } from './dto/post-appeal.dto';
import {
  PostCommentsQueryDto,
  PostReactionsQueryDto,
  PostSharesQueryDto,
} from './dto/post-interactions-query.dto';
import { PostQueryDto } from './dto/post-query.dto';
import { ReactPostDto } from './dto/react-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { PostAppeal } from './entities/post-appeal.entity';
import { PostComment } from './entities/post-comment.entity';
import { PostReaction } from './entities/post-reaction.entity';
import { PostShare } from './entities/post-share.entity';
import { Post } from './entities/post.entity';
import {
  PostAppealStatus,
  PostMediaType,
  PostModerationStatus,
  PostReactionType,
  PostVisibility,
} from './enums/post.enums';
import {
  PostAppealSummaryResponse,
  PostCommentResponse,
  PostReactionUserResponse,
  PostResponse,
  PostShareUserResponse,
  PostTaggedUserResponse,
} from './interfaces/post-response.interface';

export interface PaginatedPosts {
  items: PostResponse[];
  meta: PaginationMetaDto;
}

export interface PaginatedPostReactions {
  items: PostReactionUserResponse[];
  meta: PaginationMetaDto;
}

export interface PaginatedPostShares {
  items: PostShareUserResponse[];
  meta: PaginationMetaDto;
}

export interface PaginatedPostComments {
  items: PostCommentResponse[];
  meta: PaginationMetaDto;
}

const MAX_PREVIEW_COMMENTS_PER_POST = 20;

function isPostgresUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const record = error as { code?: unknown; driverError?: { code?: unknown } };
  return record.code === '23505' || record.driverError?.code === '23505';
}

function summarizeAppealPostExcerpt(content: string): string {
  const normalized = content.replace(/\s+/g, ' ').trim();
  if (!normalized) return 'bài viết đính kèm phương tiện';
  if (normalized.length <= 80) return `"${normalized}"`;
  return `"${normalized.slice(0, 77)}..."`;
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

@Injectable()
export class PostsService {
  private readonly logger = new Logger(PostsService.name);

  constructor(
    @InjectRepository(Post)
    private readonly postRepository: Repository<Post>,
    @InjectRepository(PostReaction)
    private readonly postReactionRepository: Repository<PostReaction>,
    @InjectRepository(PostComment)
    private readonly postCommentRepository: Repository<PostComment>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Friendship)
    private readonly friendshipRepository: Repository<Friendship>,
    @Optional()
    @InjectRepository(PostShare)
    private readonly postShareRepository?: Repository<PostShare>,
    @Optional()
    @InjectRepository(PostAppeal)
    private readonly postAppealRepository?: Repository<PostAppeal>,
    @Optional()
    private readonly notificationsService?: NotificationsService,
    @Optional()
    private readonly dataSource?: DataSource,
  ) {}

  async create(
    currentUser: AuthenticatedUser,
    dto: CreatePostDto,
  ): Promise<PostResponse> {
    const content = dto.content?.trim() ?? '';
    const media = dto.media ?? [];

    if (content.length === 0 && media.length === 0) {
      throw new BadRequestException(
        'Vui lòng nhập nội dung hoặc đính kèm ít nhất một ảnh, video, bản ghi âm',
      );
    }

    const taggedUserIds = await this.resolveTaggedUserIds(
      dto.taggedUserIds,
      currentUser.id,
    );

    const visibility =
      currentUser.role === UserRole.ADMIN
        ? PostVisibility.PUBLIC
        : (dto.visibility ?? PostVisibility.PUBLIC);

    const created = await this.postRepository.save(
      this.postRepository.create({
        authorId: currentUser.id,
        content,
        visibility,
        media,
        taggedUserIds: taggedUserIds.length > 0 ? taggedUserIds : null,
      }),
    );

    const [response] = await this.toResponses(
      [await this.getPostOrThrow(created.id)],
      currentUser,
    );
    return response;
  }

  async update(
    currentUser: AuthenticatedUser,
    id: string,
    dto: UpdatePostDto,
  ): Promise<PostResponse> {
    const post = await this.getPostOrThrow(id);

    if (post.authorId !== currentUser.id) {
      throw new ForbiddenException(
        'Bạn chỉ có thể chỉnh sửa bài viết của chính mình',
      );
    }

    const nextContent =
      dto.content !== undefined ? dto.content.trim() : post.content;
    const nextMedia = dto.media !== undefined ? dto.media : (post.media ?? []);

    if (nextContent.length === 0 && nextMedia.length === 0) {
      throw new BadRequestException(
        'Vui lòng nhập nội dung hoặc đính kèm ít nhất một ảnh, video, bản ghi âm',
      );
    }

    if (
      nextMedia.filter((item) => item.type === PostMediaType.AUDIO).length > 1
    ) {
      throw new BadRequestException(
        'Mỗi bài viết chỉ có thể đính kèm tối đa một bản ghi âm',
      );
    }

    const nextVisibility =
      dto.visibility !== undefined
        ? currentUser.role === UserRole.ADMIN
          ? PostVisibility.PUBLIC
          : dto.visibility
        : post.visibility;

    const nextTaggedUserIds =
      dto.taggedUserIds !== undefined
        ? await this.resolveTaggedUserIds(dto.taggedUserIds, currentUser.id)
        : (post.taggedUserIds ?? []);

    post.content = nextContent;
    post.visibility = nextVisibility;
    post.media = nextMedia;
    post.taggedUserIds =
      nextTaggedUserIds.length > 0 ? nextTaggedUserIds : null;

    const saved = await this.postRepository.save(post);
    const [response] = await this.toResponses(
      [await this.getPostOrThrow(saved.id)],
      currentUser,
    );
    return response;
  }

  async findAllPaginated(
    currentUser: AuthenticatedUser,
    query: PostQueryDto,
  ): Promise<PaginatedPosts> {
    const { page, limit, search, visibility, authorId, filter, mediaType } =
      query;

    if (filter === 'saved') {
      throw new NotImplementedException(
        'Tính năng bài viết đã lưu hiện chưa được hỗ trợ trên hệ thống',
      );
    }

    const friendIds = await this.getAcceptedFriendIds(currentUser.id);

    if (filter === 'friends' && friendIds.length === 0) {
      return {
        items: [],
        meta: new PaginationMetaDto(page, limit, 0),
      };
    }

    const qb = this.postRepository
      .createQueryBuilder('post')
      .leftJoinAndSelect('post.author', 'author');

    if (filter === 'mine') {
      qb.where('post.authorId = :me', { me: currentUser.id });
    } else if (filter === 'friends') {
      qb.where('post.authorId IN (:...friendIds)', { friendIds }).andWhere(
        'post.visibility IN (:...friendVisibilities)',
        {
          friendVisibilities: [PostVisibility.PUBLIC, PostVisibility.FRIENDS],
        },
      );
    } else if (currentUser.role === UserRole.ADMIN && authorId) {
      // Quản trị viên xem toàn bộ bài viết của một người dùng cụ thể phục vụ kiểm duyệt
      qb.where('post.authorId = :authorId', { authorId });
    } else {
      qb.where(
        new Brackets((visibleScope) => {
          visibleScope
            .where('post.visibility = :publicVisibility', {
              publicVisibility: PostVisibility.PUBLIC,
            })
            .orWhere('post.authorId = :me', { me: currentUser.id });

          if (friendIds.length > 0) {
            visibleScope.orWhere(
              '(post.visibility = :friendsVisibility AND post.authorId IN (:...friendIds))',
              {
                friendsVisibility: PostVisibility.FRIENDS,
                friendIds,
              },
            );
          }
        }),
      );
    }

    const isAdminProfileView =
      currentUser.role === UserRole.ADMIN && Boolean(authorId);

    if (!isAdminProfileView) {
      qb.andWhere(
        new Brackets((moderationScope) => {
          moderationScope
            .where('post.moderationStatus = :activeModerationStatus', {
              activeModerationStatus: PostModerationStatus.ACTIVE,
            })
            .orWhere('post.authorId = :moderationOwnerId', {
              moderationOwnerId: currentUser.id,
            });
        }),
      );
    }

    if (visibility) {
      qb.andWhere('post.visibility = :visibility', { visibility });
    }
    if (authorId) {
      qb.andWhere('post.authorId = :authorId', { authorId });
    }
    const keyword = search?.trim();
    if (keyword) {
      qb.andWhere('post.content ILIKE :keyword', { keyword: `%${keyword}%` });
    }
    if (mediaType) {
      qb.andWhere('post.media @> CAST(:mediaFilter AS jsonb)', {
        mediaFilter: JSON.stringify([{ type: mediaType }]),
      });
    }

    const [posts, totalItems] = await qb
      .orderBy('post.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      items: await this.toResponses(posts, currentUser),
      meta: new PaginationMetaDto(page, limit, totalItems),
    };
  }

  async findOne(
    currentUser: AuthenticatedUser,
    id: string,
  ): Promise<PostResponse> {
    const post = await this.assertCanViewPost(currentUser, id);
    const [response] = await this.toResponses([post], currentUser);
    return response;
  }

  async getPostComments(
    currentUser: AuthenticatedUser,
    postId: string,
    query: PostCommentsQueryDto,
  ): Promise<PaginatedPostComments> {
    const post = await this.assertCanViewPost(currentUser, postId);
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    const [rootComments, totalRoots] =
      await this.postCommentRepository.findAndCount({
        where: { postId: post.id, parentId: IsNull() },
        order: { createdAt: 'ASC' },
        skip: (page - 1) * limit,
        take: limit,
      });

    const rootIds = rootComments.map((item) => item.id);
    const replies =
      rootIds.length > 0
        ? await this.postCommentRepository.find({
            where: { postId: post.id, parentId: In(rootIds) },
            order: { createdAt: 'ASC' },
          })
        : [];

    const combined = [...rootComments, ...replies];
    const items: PostCommentResponse[] = combined.map((comment) => ({
      id: comment.id,
      parentId: comment.parentId ?? null,
      author: {
        id: comment.author?.id ?? comment.authorId,
        fullName: comment.author?.fullName ?? 'Người dùng Lyora',
        avatarUrl: comment.author?.avatarUrl ?? null,
        avatarViolation: buildAvatarViolation(comment.author),
      },
      content: comment.content,
      media: comment.media ?? null,
      createdAt: comment.createdAt.toISOString(),
    }));

    return {
      items,
      meta: new PaginationMetaDto(page, limit, totalRoots),
    };
  }

  async createAppeal(
    currentUser: AuthenticatedUser,
    postId: string,
    dto: CreatePostAppealDto,
  ): Promise<PostAppealSummaryResponse> {
    if (!this.postAppealRepository) {
      throw new NotImplementedException(
        'Hệ thống khiếu nại bài viết hiện chưa sẵn sàng',
      );
    }

    const post = await this.getPostOrThrow(postId);
    if (post.authorId !== currentUser.id) {
      throw new ForbiddenException(
        'Bạn chỉ có thể khiếu nại bài viết của chính mình',
      );
    }
    if (post.moderationStatus !== PostModerationStatus.HIDDEN) {
      throw new BadRequestException(
        'Chỉ có thể gửi khiếu nại đối với bài viết đang bị ẩn',
      );
    }

    const existingPending = await this.postAppealRepository.findOne({
      where: { postId: post.id, status: PostAppealStatus.PENDING },
    });
    if (existingPending) {
      throw new BadRequestException(
        'Bài viết này đang có một khiếu nại chờ quản trị viên xem xét',
      );
    }

    const created = await this.postAppealRepository.save(
      this.postAppealRepository.create({
        postId: post.id,
        appellantId: currentUser.id,
        reasonCategory: dto.reasonCategory.trim(),
        reasonDetail: dto.reasonDetail.trim(),
        status: PostAppealStatus.PENDING,
      }),
    );

    if (this.notificationsService) {
      const admins = await this.userRepository.find({
        select: { id: true },
        where: { role: UserRole.ADMIN, isActive: true },
      });
      const appellantName = post.author?.fullName?.trim() || currentUser.email;
      const excerpt = summarizeAppealPostExcerpt(post.content);

      await Promise.all(
        admins.map((admin) =>
          this.notificationsService!.createModerationNotice({
            recipientId: admin.id,
            actorId: currentUser.id,
            type: NotificationType.POST_APPEAL_SUBMITTED,
            title: 'Có khiếu nại mới về bài viết bị ẩn',
            description: `${appellantName} đã gửi khiếu nại cho bài viết ${excerpt}. Lý do: ${created.reasonCategory}.`,
            targetPath: '/admin/posts?tab=appeals',
          }),
        ),
      );
    }

    return {
      id: created.id,
      status: created.status,
      reasonCategory: created.reasonCategory,
      reasonDetail: created.reasonDetail,
      adminEvidence: created.adminEvidence ?? null,
      createdAt: created.createdAt.toISOString(),
      resolvedAt: created.resolvedAt ? created.resolvedAt.toISOString() : null,
      resolvedBy: null,
    };
  }

  async reactToPost(
    currentUser: AuthenticatedUser,
    postId: string,
    dto: ReactPostDto,
  ): Promise<PostResponse> {
    const mode = dto.mode ?? 'toggle';
    if (mode === 'toggle' && dto.reactionType === null) {
      throw new BadRequestException('Loại cảm xúc không hợp lệ');
    }

    const post = await this.assertCanViewPost(currentUser, postId);
    if (post.moderationStatus === PostModerationStatus.HIDDEN) {
      throw new BadRequestException(
        'Không thể bày tỏ cảm xúc với bài viết đang bị ẩn',
      );
    }

    let shouldNotify = false;

    await this.runInTransaction(async (manager) => {
      const reactionRepo = manager
        ? manager.getRepository(PostReaction)
        : this.postReactionRepository;
      const postRepo = manager
        ? manager.getRepository(Post)
        : this.postRepository;

      const existing = await reactionRepo.findOne({
        where: { postId: post.id, userId: currentUser.id },
      });

      if (mode === 'set') {
        if (dto.reactionType === null) {
          if (existing) {
            await reactionRepo.delete(existing.id);
          } else {
            await reactionRepo.delete({
              postId: post.id,
              userId: currentUser.id,
            });
          }
          shouldNotify = false;
        } else if (existing) {
          if (existing.type !== dto.reactionType) {
            existing.type = dto.reactionType;
            await reactionRepo.save(existing);
            shouldNotify = true;
          }
        } else {
          try {
            await reactionRepo.save(
              reactionRepo.create({
                postId: post.id,
                userId: currentUser.id,
                type: dto.reactionType,
              }),
            );
            shouldNotify = true;
          } catch (err) {
            if (!isPostgresUniqueViolation(err)) {
              throw err;
            }
            await reactionRepo.update(
              { postId: post.id, userId: currentUser.id },
              { type: dto.reactionType },
            );
          }
        }
      } else {
        const targetType = dto.reactionType!;
        if (existing) {
          if (existing.type === targetType) {
            await reactionRepo.delete(existing.id);
            shouldNotify = false;
          } else {
            existing.type = targetType;
            await reactionRepo.save(existing);
            shouldNotify = true;
          }
        } else {
          try {
            await reactionRepo.save(
              reactionRepo.create({
                postId: post.id,
                userId: currentUser.id,
                type: targetType,
              }),
            );
            shouldNotify = true;
          } catch (err) {
            if (!isPostgresUniqueViolation(err)) {
              throw err;
            }
            await reactionRepo.update(
              { postId: post.id, userId: currentUser.id },
              { type: targetType },
            );
          }
        }
      }

      const reactionsCount = await reactionRepo.count({
        where: { postId: post.id },
      });
      await postRepo.update(post.id, { reactionsCount });
    });

    if (shouldNotify) {
      await this.notifyPostInteraction(
        currentUser,
        post,
        NotificationType.POST_REACTED,
      );
    }

    const refreshed = await this.getPostOrThrow(post.id);
    const [response] = await this.toResponses([refreshed], currentUser);
    return response;
  }

  async addComment(
    currentUser: AuthenticatedUser,
    postId: string,
    dto: CreatePostCommentDto,
  ): Promise<PostCommentResponse> {
    const content = dto.content?.trim() ?? '';
    const media = dto.media ?? null;

    if (content.length === 0 && !media) {
      throw new BadRequestException(
        'Vui lòng nhập nội dung hoặc đính kèm ảnh/video cho bình luận',
      );
    }

    if (
      media &&
      media.type !== PostMediaType.IMAGE &&
      media.type !== PostMediaType.VIDEO
    ) {
      throw new BadRequestException(
        'Bình luận chỉ hỗ trợ đính kèm hình ảnh hoặc video',
      );
    }

    const post = await this.assertCanViewPost(currentUser, postId);
    if (post.moderationStatus === PostModerationStatus.HIDDEN) {
      throw new BadRequestException(
        'Không thể bình luận vào bài viết đang bị ẩn',
      );
    }

    const savedComment = await this.runInTransaction(async (manager) => {
      const commentRepo = manager
        ? manager.getRepository(PostComment)
        : this.postCommentRepository;
      const postRepo = manager
        ? manager.getRepository(Post)
        : this.postRepository;

      if (dto.parentId) {
        const parentComment = await commentRepo.findOne({
          where: { id: dto.parentId, postId: post.id },
        });
        if (!parentComment) {
          throw new BadRequestException('Bình luận gốc không tồn tại');
        }
        if (parentComment.parentId) {
          throw new BadRequestException(
            'Không hỗ trợ trả lời sâu quá 2 cấp bình luận',
          );
        }
      }

      const created = await commentRepo.save(
        commentRepo.create({
          postId: post.id,
          authorId: currentUser.id,
          parentId: dto.parentId ?? null,
          content,
          media,
        }),
      );

      const commentsCount = await commentRepo.count({
        where: { postId: post.id },
      });
      await postRepo.update(post.id, { commentsCount });

      return created;
    });

    const author =
      savedComment.author ??
      (await this.userRepository.findOne({
        where: { id: currentUser.id },
      }));

    await this.notifyPostInteraction(
      currentUser,
      post,
      NotificationType.POST_COMMENTED,
      author?.fullName,
    );

    return {
      id: savedComment.id,
      parentId: savedComment.parentId ?? null,
      author: {
        id: author?.id ?? currentUser.id,
        fullName: author?.fullName ?? 'Người dùng Lyora',
        avatarUrl: author?.avatarUrl ?? null,
        avatarViolation: buildAvatarViolation(author),
      },
      content: savedComment.content,
      media: savedComment.media ?? null,
      createdAt: (savedComment.createdAt ?? new Date()).toISOString(),
    };
  }

  async sharePost(
    currentUser: AuthenticatedUser,
    postId: string,
  ): Promise<PostResponse> {
    const post = await this.assertCanViewPost(currentUser, postId);
    if (post.moderationStatus === PostModerationStatus.HIDDEN) {
      throw new BadRequestException('Không thể chia sẻ bài viết đang bị ẩn');
    }

    await this.runInTransaction(async (manager) => {
      const postRepo = manager
        ? manager.getRepository(Post)
        : this.postRepository;
      const shareRepo = manager
        ? manager.getRepository(PostShare)
        : this.postShareRepository;

      if (shareRepo) {
        await shareRepo.save(
          shareRepo.create({
            postId: post.id,
            userId: currentUser.id,
          }),
        );
        const sharesCount = await shareRepo.count({
          where: { postId: post.id },
        });
        await postRepo.update(post.id, { sharesCount });
      } else {
        await postRepo.update(post.id, {
          sharesCount: post.sharesCount + 1,
        });
      }
    });

    await this.notifyPostInteraction(
      currentUser,
      post,
      NotificationType.POST_SHARED,
    );

    const refreshed = await this.getPostOrThrow(post.id);
    const [response] = await this.toResponses([refreshed], currentUser);
    return response;
  }

  private async notifyPostInteraction(
    currentUser: AuthenticatedUser,
    post: Post,
    type:
      | NotificationType.POST_REACTED
      | NotificationType.POST_COMMENTED
      | NotificationType.POST_SHARED,
    knownActorName?: string | null,
  ): Promise<void> {
    if (!this.notificationsService || post.authorId === currentUser.id) {
      return;
    }

    try {
      let actorName = knownActorName?.trim();
      if (!actorName) {
        const actor = await this.userRepository.findOne({
          select: { id: true, fullName: true },
          where: { id: currentUser.id },
        });
        actorName = actor?.fullName?.trim() || 'Một thành viên Lyora';
      }

      const title =
        type === NotificationType.POST_REACTED
          ? `${actorName} đã bày tỏ cảm xúc về bài viết của bạn`
          : type === NotificationType.POST_COMMENTED
            ? `${actorName} đã bình luận về bài viết của bạn`
            : `${actorName} đã chia sẻ bài viết của bạn`;

      const hasVideo = (post.media ?? []).some(
        (item) => item.type === PostMediaType.VIDEO,
      );
      const targetPath = hasVideo
        ? `/videos?post=${post.id}`
        : `/posts/${post.id}`;

      await this.notificationsService.createPostInteractionNotice({
        recipientId: post.authorId,
        actorId: currentUser.id,
        type,
        title,
        description: summarizeAppealPostExcerpt(post.content),
        targetPath,
      });
    } catch (err) {
      this.logger.warn(
        `Không thể gửi thông báo tương tác bài viết (${type}): ${(err as Error).message}`,
      );
    }
  }

  private async runInTransaction<T>(
    work: (manager?: EntityManager) => Promise<T>,
  ): Promise<T> {
    if (this.dataSource) {
      return this.dataSource.transaction((manager) => work(manager));
    }
    return work(undefined);
  }

  async getPostReactions(
    currentUser: AuthenticatedUser,
    postId: string,
    query: PostReactionsQueryDto,
  ): Promise<PaginatedPostReactions> {
    const post = await this.assertCanViewPost(currentUser, postId);
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    const [rows, totalItems] = await this.postReactionRepository.findAndCount({
      where: {
        postId: post.id,
        ...(query.reactionType ? { type: query.reactionType } : {}),
      },
      relations: { user: true },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    const isAdmin = currentUser.role === UserRole.ADMIN;
    const items: PostReactionUserResponse[] = rows.map((row) => ({
      id: row.id,
      user: {
        id: row.user?.id ?? row.userId,
        fullName: row.user?.fullName ?? 'Người dùng Lyora',
        ...(isAdmin || row.userId === currentUser.id
          ? { email: row.user?.email }
          : {}),
        avatarUrl: row.user?.avatarUrl ?? null,
      },
      reactionType: row.type,
      createdAt: row.createdAt.toISOString(),
    }));

    return {
      items,
      meta: new PaginationMetaDto(page, limit, totalItems),
    };
  }

  async getPostShares(
    currentUser: AuthenticatedUser,
    postId: string,
    query: PostSharesQueryDto,
  ): Promise<PaginatedPostShares> {
    const post = await this.assertCanViewPost(currentUser, postId);
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    if (!this.postShareRepository) {
      return {
        items: [],
        meta: new PaginationMetaDto(page, limit, 0),
      };
    }

    const [rows, totalItems] = await this.postShareRepository.findAndCount({
      where: { postId: post.id },
      relations: { user: true },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    const isAdmin = currentUser.role === UserRole.ADMIN;
    const items: PostShareUserResponse[] = rows.map((row) => ({
      id: row.id,
      user: {
        id: row.user?.id ?? row.userId,
        fullName: row.user?.fullName ?? 'Người dùng Lyora',
        ...(isAdmin || row.userId === currentUser.id
          ? { email: row.user?.email }
          : {}),
        avatarUrl: row.user?.avatarUrl ?? null,
      },
      createdAt: row.createdAt.toISOString(),
    }));

    return {
      items,
      meta: new PaginationMetaDto(page, limit, totalItems),
    };
  }

  private async assertCanViewPost(
    currentUser: AuthenticatedUser,
    id: string,
  ): Promise<Post> {
    const post = await this.getPostOrThrow(id);
    const isHidden = post.moderationStatus === PostModerationStatus.HIDDEN;
    if (
      isHidden &&
      post.authorId !== currentUser.id &&
      currentUser.role !== UserRole.ADMIN
    ) {
      throw new NotFoundException('Không tìm thấy bài viết');
    }

    const isFriendVisible =
      post.visibility === PostVisibility.FRIENDS &&
      (await this.isAcceptedFriend(currentUser.id, post.authorId));

    const canView =
      post.visibility === PostVisibility.PUBLIC ||
      post.authorId === currentUser.id ||
      currentUser.role === UserRole.ADMIN ||
      isFriendVisible;

    if (!canView) {
      throw new NotFoundException('Không tìm thấy bài viết');
    }
    return post;
  }

  async remove(currentUser: AuthenticatedUser, id: string): Promise<void> {
    const post = await this.getPostOrThrow(id);

    if (
      post.authorId !== currentUser.id &&
      currentUser.role !== UserRole.ADMIN
    ) {
      throw new ForbiddenException('Bạn không có quyền xóa bài viết này');
    }
    await this.postRepository.softDelete(post.id);
  }

  private async getPostOrThrow(id: string): Promise<Post> {
    if (!isUUID(id, '4')) {
      throw new NotFoundException('Không tìm thấy bài viết');
    }
    const post = await this.postRepository.findOne({ where: { id } });
    if (!post) {
      throw new NotFoundException('Không tìm thấy bài viết');
    }
    return post;
  }

  private async getAcceptedFriendIds(userId: string): Promise<string[]> {
    const friendships = await this.friendshipRepository.find({
      where: [
        { userId, status: FriendshipStatus.ACCEPTED },
        { friendId: userId, status: FriendshipStatus.ACCEPTED },
      ],
    });
    return friendships.map((f) =>
      f.userId === userId ? f.friendId : f.userId,
    );
  }

  private async isAcceptedFriend(
    userAId: string,
    userBId: string,
  ): Promise<boolean> {
    if (userAId === userBId) return true;
    const friendship = await this.friendshipRepository.findOne({
      where: [
        {
          userId: userAId,
          friendId: userBId,
          status: FriendshipStatus.ACCEPTED,
        },
        {
          userId: userBId,
          friendId: userAId,
          status: FriendshipStatus.ACCEPTED,
        },
      ],
    });
    return Boolean(friendship);
  }

  private async resolveTaggedUserIds(
    taggedUserIds: string[] | undefined,
    authorId: string,
  ): Promise<string[]> {
    const candidates = [...new Set(taggedUserIds ?? [])].filter(
      (userId) => userId !== authorId,
    );
    if (candidates.length === 0) {
      return [];
    }
    const users = await this.userRepository.find({
      select: { id: true },
      where: { id: In(candidates), isActive: true },
    });
    return users.map((user) => user.id);
  }

  private async toResponses(
    posts: Post[],
    currentUser: AuthenticatedUser,
  ): Promise<PostResponse[]> {
    if (posts.length === 0) {
      return [];
    }

    const currentUserId = currentUser.id;
    const isAdmin = currentUser.role === UserRole.ADMIN;
    const postIds = posts.map((post) => post.id);
    const moderationPostIds = isAdmin
      ? postIds
      : posts.filter((p) => p.authorId === currentUserId).map((p) => p.id);
    const allTaggedUserIds = [
      ...new Set(posts.flatMap((post) => post.taggedUserIds ?? [])),
    ];

    const useAggregateReactionQuery =
      typeof this.postReactionRepository.createQueryBuilder === 'function';

    const [
      aggregatedReactions,
      userReactions,
      legacyReactions,
      rawComments,
      appeals,
      taggedUsers,
    ] = await Promise.all([
      useAggregateReactionQuery
        ? this.postReactionRepository
            .createQueryBuilder('reaction')
            .select('reaction.postId', 'postId')
            .addSelect('reaction.type', 'type')
            .addSelect('COUNT(*)', 'count')
            .where('reaction.postId IN (:...postIds)', { postIds })
            .groupBy('reaction.postId')
            .addGroupBy('reaction.type')
            .getRawMany<{
              postId: string;
              type: PostReactionType;
              count: string;
            }>()
        : Promise.resolve(null),
      useAggregateReactionQuery
        ? this.postReactionRepository.find({
            select: { postId: true, type: true },
            where: { postId: In(postIds), userId: currentUserId },
          })
        : Promise.resolve(null),
      !useAggregateReactionQuery
        ? this.postReactionRepository.find({
            where: { postId: In(postIds) },
          })
        : Promise.resolve(null),
      this.postCommentRepository.find({
        where: { postId: In(postIds) },
        order: { createdAt: 'DESC' },
        take: postIds.length * MAX_PREVIEW_COMMENTS_PER_POST,
      }),
      this.postAppealRepository && moderationPostIds.length > 0
        ? this.postAppealRepository.find({
            where: { postId: In(moderationPostIds) },
            relations: { resolvedBy: true },
            order: { createdAt: 'DESC' },
          })
        : Promise.resolve([]),
      allTaggedUserIds.length > 0
        ? this.userRepository.find({
            select: { id: true, fullName: true },
            where: { id: In(allTaggedUserIds) },
          })
        : Promise.resolve([]),
    ]);

    const comments = [...rawComments].reverse();

    const taggedUserMap = new Map<string, PostTaggedUserResponse>();
    for (const user of taggedUsers) {
      taggedUserMap.set(user.id, {
        id: user.id,
        fullName: user.fullName,
      });
    }

    const latestAppealByPost = new Map<string, PostAppealSummaryResponse>();
    const appealsByPost = new Map<string, PostAppealSummaryResponse[]>();
    for (const appeal of appeals) {
      const mapped: PostAppealSummaryResponse = {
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
      const list = appealsByPost.get(appeal.postId) ?? [];
      list.push(mapped);
      appealsByPost.set(appeal.postId, list);
      if (!latestAppealByPost.has(appeal.postId)) {
        latestAppealByPost.set(appeal.postId, mapped);
      }
    }

    const breakdownByPost = new Map<string, Record<PostReactionType, number>>();
    const totalReactionsByPost = new Map<string, number>();
    const userReactionByPost = new Map<string, PostReactionType>();

    if (aggregatedReactions) {
      for (const row of aggregatedReactions) {
        const parsedCount = Number(row.count) || 0;
        const breakdown =
          breakdownByPost.get(row.postId) ?? createEmptyReactionBreakdown();
        breakdown[row.type] = (breakdown[row.type] ?? 0) + parsedCount;
        breakdownByPost.set(row.postId, breakdown);
        totalReactionsByPost.set(
          row.postId,
          (totalReactionsByPost.get(row.postId) ?? 0) + parsedCount,
        );
      }
      for (const reaction of userReactions ?? []) {
        userReactionByPost.set(reaction.postId, reaction.type);
      }
    } else {
      for (const reaction of legacyReactions ?? []) {
        const breakdown =
          breakdownByPost.get(reaction.postId) ??
          createEmptyReactionBreakdown();
        breakdown[reaction.type] = (breakdown[reaction.type] ?? 0) + 1;
        breakdownByPost.set(reaction.postId, breakdown);

        totalReactionsByPost.set(
          reaction.postId,
          (totalReactionsByPost.get(reaction.postId) ?? 0) + 1,
        );

        if (reaction.userId === currentUserId) {
          userReactionByPost.set(reaction.postId, reaction.type);
        }
      }
    }

    const commentsByPost = new Map<string, PostCommentResponse[]>();
    for (const comment of comments) {
      const list = commentsByPost.get(comment.postId) ?? [];
      list.push({
        id: comment.id,
        parentId: comment.parentId ?? null,
        author: {
          id: comment.author?.id ?? comment.authorId,
          fullName: comment.author?.fullName ?? 'Người dùng Lyora',
          avatarUrl: comment.author?.avatarUrl ?? null,
          avatarViolation: buildAvatarViolation(comment.author),
        },
        content: comment.content,
        media: comment.media ?? null,
        createdAt: comment.createdAt.toISOString(),
      });
      if (list.length > MAX_PREVIEW_COMMENTS_PER_POST) {
        list.shift();
      }
      commentsByPost.set(comment.postId, list);
    }

    return posts.map((post) => {
      const postComments = commentsByPost.get(post.id) ?? [];
      const breakdown =
        breakdownByPost.get(post.id) ?? createEmptyReactionBreakdown();
      const reactionCount =
        totalReactionsByPost.get(post.id) ?? post.reactionsCount;
      const commentCount = Math.max(postComments.length, post.commentsCount);

      const canViewModeration = isAdmin || post.authorId === currentUserId;
      const moderationStatus =
        post.moderationStatus ?? PostModerationStatus.ACTIVE;

      return {
        id: post.id,
        author: {
          id: post.author.id,
          fullName: post.author.fullName,
          ...(post.authorId === currentUserId || isAdmin
            ? { email: post.author.email }
            : {}),
          avatarUrl: post.author.avatarUrl ?? null,
          avatarViolation: buildAvatarViolation(post.author),
        },
        content: post.content,
        visibility: post.visibility,
        media: post.media ?? [],
        taggedUserIds: post.taggedUserIds ?? [],
        taggedUsers: (post.taggedUserIds ?? [])
          .map((taggedId) => taggedUserMap.get(taggedId))
          .filter((item): item is PostTaggedUserResponse => Boolean(item)),
        moderationStatus,
        violationFlag:
          post.isViolationFlagged && post.violationReason
            ? {
                reason: post.violationReason,
                flaggedAt: post.violationFlaggedAt
                  ? post.violationFlaggedAt.toISOString()
                  : null,
              }
            : null,
        ...(canViewModeration
          ? {
              moderationReason: post.moderationReason ?? null,
              moderatedAt: post.moderatedAt
                ? post.moderatedAt.toISOString()
                : null,
              appeal: latestAppealByPost.get(post.id) ?? null,
              appeals: appealsByPost.get(post.id) ?? [],
            }
          : {}),
        reactionCount,
        reactionBreakdown: breakdown,
        userReaction: userReactionByPost.get(post.id) ?? null,
        commentCount,
        comments: postComments,
        shareCount: post.sharesCount,
        bookmarkCount: 0,
        isBookmarked: false,
        createdAt: post.createdAt.toISOString(),
        updatedAt: post.updatedAt.toISOString(),
      };
    });
  }
}
