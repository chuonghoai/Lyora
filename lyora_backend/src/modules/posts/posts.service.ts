import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  NotImplementedException,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import {
  Brackets,
  DataSource,
  EntityManager,
  In,
  IsNull,
  Not,
  Repository,
  SelectQueryBuilder,
} from 'typeorm';
import { PaginationMetaDto } from '../../common/dto/api-response.dto';
import {
  ADMIN_ROLES,
  isAdminRole,
  UserRole,
} from '../../common/enums/role.enum';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { UserBlocksService } from '../blocks/blocks.service';
import { FollowsService } from '../follows/follows.service';
import { Friendship } from '../friends/entities/friendship.entity';
import { FriendshipStatus } from '../friends/enums/friendship-status.enum';
import { GroupMember } from '../groups/entities/group-member.entity';
import { Group } from '../groups/entities/group.entity';
import {
  GroupMemberRole,
  GroupMemberStatus,
  GroupPostApprovalStatus,
  GroupPrivacy,
} from '../groups/enums/group.enums';
import { CommentMention } from '../hashtags/entities/comment-mention.entity';
import { PostHashtag } from '../hashtags/entities/post-hashtag.entity';
import { PostMention } from '../hashtags/entities/post-mention.entity';
import { HashtagsService } from '../hashtags/hashtags.service';
import type {
  MentionInputItem,
  MentionResponseItem,
} from '../hashtags/interfaces/hashtag.interface';
import { normalizeHashtagName } from '../hashtags/utils/social-text.util';
import { NotificationType } from '../notifications/entities/notification.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { buildAvatarViolation } from '../users/dto/flag-profile-media-violation.dto';
import { User } from '../users/entities/user.entity';
import { CreatePostCommentDto } from './dto/create-post-comment.dto';
import { CreatePostDto } from './dto/create-post.dto';
import { MyActivityQueryDto } from './dto/my-activity-query.dto';
import { CreatePostAppealDto } from './dto/post-appeal.dto';
import {
  PostCommentsQueryDto,
  PostReactionsQueryDto,
  PostSharesQueryDto,
} from './dto/post-interactions-query.dto';
import { PostQueryDto } from './dto/post-query.dto';
import { ReactPostDto } from './dto/react-post.dto';
import { SharePostDto } from './dto/share-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { PostAppeal } from './entities/post-appeal.entity';
import { PostBookmark } from './entities/post-bookmark.entity';
import { ViolationWarning } from '../reports/entities/violation-warning.entity';
import { PostCommentReaction } from './entities/post-comment-reaction.entity';
import { PostComment } from './entities/post-comment.entity';
import { PostFeedback } from './entities/post-feedback.entity';
import { PostModerationReview } from './entities/post-moderation-review.entity';
import { PostReaction } from './entities/post-reaction.entity';
import { PostShare } from './entities/post-share.entity';
import { Post } from './entities/post.entity';
import {
  FEED_CANDIDATE_LIMIT,
  FEED_CANDIDATE_WINDOW_DAYS,
  FEED_SNAPSHOT_REFRESH_SECONDS,
  FeedRankingService,
} from './services/feed-ranking.service';
import { resolveTopicFields } from './services/post-tagging.service';
import { PostAiModerationService } from './services/post-ai-moderation.service';
import {
  PostAppealStatus,
  PostMediaType,
  PostModerationReviewActionType,
  PostModerationReviewStatus,
  PostModerationStatus,
  PostReactionType,
  PostFeedbackType,
  PostShareMode,
  PostTopicsStatus,
  PostVisibility,
} from './enums/post.enums';
import { SubmitPostModerationReviewDto } from './dto/post-moderation-review.dto';
import {
  PostAiModerationBlockDetails,
  SubmitPostModerationReviewResponse,
} from './interfaces/post-moderation-review.interface';
import type { PostMediaItem } from './interfaces/post-media.interface';
import {
  ActivityPostSummaryResponse,
  MyActivityItemResponse,
  PostAppealSummaryResponse,
  PostOwnerWarningResponse,
  PostCommentResponse,
  PostGroupSummaryResponse,
  PostReactionUserResponse,
  PostResponse,
  PostShareUserResponse,
  PostTaggedUserResponse,
  SharedPostPreviewResponse,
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

export interface PaginatedMyActivity {
  items: MyActivityItemResponse[];
  meta: PaginationMetaDto;
}

export function resolveSharedPostPreview(
  post: Pick<Post, 'sharedPostId' | 'content' | 'media'>,
  sharedPostMap: Map<string, SharedPostPreviewResponse>,
): SharedPostPreviewResponse | null {
  if (post.sharedPostId) {
    return (
      sharedPostMap.get(post.sharedPostId) ?? {
        id: post.sharedPostId,
        isUnavailable: true,
      }
    );
  }
  const hasContent = (post.content?.trim() ?? '').length > 0;
  const hasMedia = Array.isArray(post.media) && post.media.length > 0;
  if (!hasContent && !hasMedia) {
    return { id: '', isUnavailable: true };
  }
  return null;
}

export async function hardDeletePostInTransaction(
  manager: EntityManager,
  post: Pick<Post, 'id' | 'groupId' | 'groupApprovalStatus'>,
): Promise<void> {
  // 1. Gỡ liên kết sharedPostId trên các bài chia sẻ lại (giữ lại bài chia sẻ)
  await manager
    .createQueryBuilder()
    .update(Post)
    .set({ sharedPostId: null })
    .where('"sharedPostId" = :postId', { postId: post.id })
    .execute();

  // 2. Gỡ liên kết targetPostId / publishedPostId trên post_moderation_reviews
  await manager
    .createQueryBuilder()
    .update(PostModerationReview)
    .set({ targetPostId: null })
    .where('"targetPostId" = :postId', { postId: post.id })
    .execute();
  await manager
    .createQueryBuilder()
    .update(PostModerationReview)
    .set({ publishedPostId: null })
    .where('"publishedPostId" = :postId', { postId: post.id })
    .execute();

  // 3. Gỡ liên kết sharedPostCopyId nếu bài bị xóa là bản sao chia sẻ lại
  await manager
    .createQueryBuilder()
    .update(PostShare)
    .set({ sharedPostCopyId: null })
    .where('"sharedPostCopyId" = :postId', { postId: post.id })
    .execute();

  // 4. Gỡ liên kết shared_post_id trên messages & ai_messages (giữ shared_post_url để UI hiển thị trạng thái đã xóa)
  await manager.query(
    'UPDATE "messages" SET "shared_post_id" = NULL WHERE "shared_post_id" = $1',
    [post.id],
  );
  await manager.query(
    'UPDATE "ai_messages" SET "shared_post_id" = NULL WHERE "shared_post_id" = $1',
    [post.id],
  );

  // 5. Xóa vĩnh viễn bình luận và các bản ghi con (comment_mentions, post_comment_reactions)
  const commentRows =
    (await manager.query<Array<{ id: string }>>(
      'SELECT "id" FROM "post_comments" WHERE "postId" = $1',
      [post.id],
    )) ?? [];
  const commentIds = commentRows.map((row) => row.id).filter(Boolean);
  if (commentIds.length > 0) {
    await manager.delete(CommentMention, { commentId: In(commentIds) });
    await manager.delete(PostCommentReaction, { commentId: In(commentIds) });
    await manager.query(
      'UPDATE "post_comments" SET "parentId" = NULL WHERE "postId" = $1',
      [post.id],
    );
    await manager.delete(PostComment, { postId: post.id });
  }

  // 6. Xóa vĩnh viễn toàn bộ bảng tương tác, hashtag, mention, feedback, khiếu nại
  await manager.delete(PostReaction, { postId: post.id });
  await manager.delete(PostShare, { postId: post.id });
  await manager.delete(PostHashtag, { postId: post.id });
  await manager.delete(PostMention, { postId: post.id });
  await manager.delete(PostFeedback, { postId: post.id });
  await manager.delete(PostAppeal, { postId: post.id });

  // 7. Giảm bộ đếm bài viết của hội nhóm (nếu bài đã được duyệt)
  if (
    post.groupId &&
    post.groupApprovalStatus === GroupPostApprovalStatus.APPROVED
  ) {
    await manager
      .createQueryBuilder()
      .update(Group)
      .set({ postsCount: () => 'GREATEST("postsCount" - 1, 0)' })
      .where('id = :groupId', { groupId: post.groupId })
      .execute();
  }

  // 8. Xóa vĩnh viễn bản ghi bài viết khỏi bảng posts
  await manager.delete(Post, { id: post.id });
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

function getReactionLabelVi(type: PostReactionType): string {
  switch (type) {
    case PostReactionType.LOVE:
      return 'Yêu thích';
    case PostReactionType.HAHA:
      return 'Haha';
    case PostReactionType.WOW:
      return 'Wow';
    case PostReactionType.SAD:
      return 'Buồn';
    case PostReactionType.ANGRY:
      return 'Phẫn nộ';
    case PostReactionType.LIKE:
    default:
      return 'Thích';
  }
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
    @Optional()
    @InjectRepository(PostCommentReaction)
    private readonly postCommentReactionRepository?: Repository<PostCommentReaction>,
    @Optional()
    private readonly feedRankingService?: FeedRankingService,
    @Optional()
    @InjectRepository(PostModerationReview)
    private readonly postModerationReviewRepository?: Repository<PostModerationReview>,
    @Optional()
    private readonly postAiModerationService?: PostAiModerationService,
    @Optional()
    private readonly hashtagsService?: HashtagsService,
    @Optional()
    @InjectRepository(Group)
    private readonly groupRepository?: Repository<Group>,
    @Optional()
    @InjectRepository(GroupMember)
    private readonly groupMemberRepository?: Repository<GroupMember>,
    @Optional()
    private readonly userBlocksService?: UserBlocksService,
    @Optional()
    private readonly followsService?: FollowsService,
    @Optional()
    @InjectRepository(PostBookmark)
    private readonly postBookmarkRepository?: Repository<PostBookmark>,
    @Optional()
    @InjectRepository(ViolationWarning)
    private readonly violationWarningRepository?: Repository<ViolationWarning>,
  ) {}

  async hydratePostsForViewer(
    posts: Post[],
    currentUser?: AuthenticatedUser,
  ): Promise<PostResponse[]> {
    return this.toResponses(posts, currentUser);
  }

  async invalidateUserFeedSnapshot(userId: string): Promise<void> {
    await this.invalidateFeedSnapshot(userId);
  }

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

    if (this.hashtagsService) {
      await this.hashtagsService.assertNoBlockedHashtags(content);
    }

    const taggedUserIds = await this.resolveTaggedUserIds(
      dto.taggedUserIds,
      currentUser.id,
    );

    let targetGroup: Group | null = null;
    let groupMemberRole: GroupMemberRole | null = null;
    let groupApprovalStatus: GroupPostApprovalStatus | null = null;

    if (dto.groupId) {
      if (!this.groupRepository || !this.groupMemberRepository) {
        throw new NotImplementedException(
          'Tính năng hội nhóm hiện chưa sẵn sàng',
        );
      }
      targetGroup = await this.groupRepository.findOne({
        where: { id: dto.groupId },
      });
      if (!targetGroup) {
        throw new NotFoundException('Không tìm thấy hội nhóm');
      }
      if (targetGroup.isLocked) {
        throw new ForbiddenException(
          'Hội nhóm hiện đang bị tạm khóa, không thể đăng bài viết mới',
        );
      }

      const membership = await this.groupMemberRepository.findOne({
        where: {
          groupId: targetGroup.id,
          userId: currentUser.id,
          status: GroupMemberStatus.APPROVED,
        },
      });
      if (!membership) {
        throw new ForbiddenException(
          'Bạn cần tham gia hội nhóm trước khi đăng bài viết',
        );
      }
      groupMemberRole = membership.role;
      const isGroupAdmin =
        membership.role === GroupMemberRole.OWNER ||
        membership.role === GroupMemberRole.ADMIN;
      groupApprovalStatus =
        targetGroup.requirePostApproval && !isGroupAdmin
          ? GroupPostApprovalStatus.PENDING
          : GroupPostApprovalStatus.APPROVED;
    }

    const visibility = targetGroup
      ? targetGroup.privacy === GroupPrivacy.PRIVATE
        ? PostVisibility.PRIVATE
        : PostVisibility.PUBLIC
      : isAdminRole(currentUser.role)
        ? PostVisibility.PUBLIC
        : (dto.visibility ?? PostVisibility.PUBLIC);

    const moderationLogId = await this.enforceAiPostModeration({
      currentUser,
      actionType: PostModerationReviewActionType.CREATE,
      targetPostId: null,
      content,
      visibility,
      media,
      taggedUserIds,
      mentions: dto.mentions,
    });

    const { created, syncedHashtags, mentionSync } =
      await this.runInTransaction(async (manager) => {
        const postRepo = manager
          ? manager.getRepository(Post)
          : this.postRepository;
        const saved = await postRepo.save(
          postRepo.create({
            authorId: currentUser.id,
            content,
            visibility,
            media,
            taggedUserIds: taggedUserIds.length > 0 ? taggedUserIds : null,
            groupId: targetGroup ? targetGroup.id : null,
            groupApprovalStatus,
            ...resolveTopicFields(content),
          }),
        );

        if (
          targetGroup &&
          groupApprovalStatus === GroupPostApprovalStatus.APPROVED
        ) {
          const groupRepo = manager
            ? manager.getRepository(Group)
            : this.groupRepository!;
          await groupRepo.increment({ id: targetGroup.id }, 'postsCount', 1);
        }

        const hashtags = this.hashtagsService
          ? await this.hashtagsService.syncPostHashtags(
              manager ?? null,
              saved.id,
              content,
            )
          : [];
        const mentions = this.hashtagsService
          ? await this.hashtagsService.syncPostMentions(
              manager ?? null,
              saved.id,
              content,
              dto.mentions,
              currentUser.id,
            )
          : { allUserIds: [], newlyAddedUserIds: [] };

        return {
          created: saved,
          syncedHashtags: hashtags,
          mentionSync: mentions,
        };
      });
    this.postAiModerationService?.linkUsageLog?.(moderationLogId, {
      type: 'POST',
      id: created.id,
    });

    const [author, taggedUsers, loadedMentionsMap] = await Promise.all([
      created.author
        ? Promise.resolve(created.author)
        : typeof this.userRepository.findOne === 'function'
          ? this.userRepository.findOne({ where: { id: currentUser.id } })
          : Promise.resolve(null),
      taggedUserIds.length > 0
        ? this.userRepository.find({
            select: { id: true, fullName: true },
            where: { id: In(taggedUserIds) },
          })
        : Promise.resolve([]),
      this.hashtagsService && mentionSync.allUserIds.length > 0
        ? this.hashtagsService.loadMentionsByPostIds([created.id])
        : Promise.resolve(new Map<string, MentionResponseItem[]>()),
      this.invalidateFeedSnapshot(currentUser.id),
    ]);

    if (mentionSync.newlyAddedUserIds.length > 0) {
      await this.notifyPostMentions({
        postId: created.id,
        postAuthorId: currentUser.id,
        visibility: created.visibility,
        content,
        actorId: currentUser.id,
        actorName: author?.fullName?.trim() || 'Người dùng Lyora',
        mentionedUserIds: mentionSync.newlyAddedUserIds,
      });
    }

    if (
      targetGroup &&
      groupApprovalStatus === GroupPostApprovalStatus.PENDING
    ) {
      await this.notifyGroupAdminsAboutPendingPost({
        group: targetGroup,
        postId: created.id,
        authorId: currentUser.id,
        authorName: author?.fullName?.trim() || 'Thành viên nhóm',
        content,
      });
    } else if (created.visibility !== PostVisibility.PRIVATE) {
      await this.notifyFollowersAboutNewPost({
        post: created,
        group: targetGroup,
        actorId: currentUser.id,
        actorName: author?.fullName?.trim() || 'Người dùng Lyora',
      });
    }

    if (!author) {
      const [response] = await this.toResponses(
        [await this.getPostOrThrow(created.id)],
        currentUser,
      );
      return response;
    }

    const taggedUserMap = new Map<string, PostTaggedUserResponse>(
      taggedUsers.map((user) => [
        user.id,
        { id: user.id, fullName: user.fullName },
      ]),
    );
    const normalizedTaggedIds = created.taggedUserIds ?? [];

    return {
      id: created.id,
      author: {
        id: author.id,
        fullName: author.fullName,
        ...(author.email !== undefined ? { email: author.email } : {}),
        avatarUrl: author.avatarUrl ?? null,
        avatarViolation: buildAvatarViolation(author),
      },
      content: created.content,
      visibility: created.visibility,
      media: created.media ?? [],
      taggedUserIds: normalizedTaggedIds,
      taggedUsers: normalizedTaggedIds
        .map((taggedId) => taggedUserMap.get(taggedId))
        .filter((item): item is PostTaggedUserResponse => Boolean(item)),
      hashtags: syncedHashtags,
      mentions: loadedMentionsMap.get(created.id) ?? [],
      group: targetGroup
        ? {
            id: targetGroup.id,
            name: targetGroup.name,
            avatarUrl: targetGroup.avatarUrl ?? null,
            privacy: targetGroup.privacy,
          }
        : null,
      groupApprovalStatus: created.groupApprovalStatus ?? null,
      groupPinnedAt: null,
      authorGroupRole: groupMemberRole,
      sharedPostId: null,
      sharedPost: null,
      moderationStatus: created.moderationStatus ?? PostModerationStatus.ACTIVE,
      violationFlag: null,
      moderationReason: null,
      moderatedAt: null,
      appeal: null,
      appeals: [],
      reactionCount: 0,
      reactionBreakdown: createEmptyReactionBreakdown(),
      userReaction: null,
      commentCount: 0,
      comments: [],
      shareCount: 0,
      bookmarkCount: 0,
      isBookmarked: false,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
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

    if (post.groupApprovalStatus === GroupPostApprovalStatus.REJECTED) {
      throw new BadRequestException(
        'Bài viết đã bị quản trị viên nhóm từ chối, không thể chỉnh sửa',
      );
    }

    const nextContent =
      dto.content !== undefined ? dto.content.trim() : post.content;
    const nextMedia = dto.media !== undefined ? dto.media : (post.media ?? []);

    if (
      nextContent.length === 0 &&
      nextMedia.length === 0 &&
      !post.sharedPostId
    ) {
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

    const nextVisibility = post.groupId
      ? post.visibility
      : dto.visibility !== undefined
        ? isAdminRole(currentUser.role)
          ? PostVisibility.PUBLIC
          : dto.visibility
        : post.visibility;

    if (this.hashtagsService) {
      await this.hashtagsService.assertNoBlockedHashtags(nextContent);
    }

    const nextTaggedUserIds =
      dto.taggedUserIds !== undefined
        ? await this.resolveTaggedUserIds(dto.taggedUserIds, currentUser.id)
        : (post.taggedUserIds ?? []);

    const hasContentChanged = nextContent !== (post.content ?? '');
    const hasMediaChanged =
      JSON.stringify(nextMedia) !== JSON.stringify(post.media ?? []);
    if (
      (hasContentChanged || hasMediaChanged) &&
      (nextContent.length > 0 || nextMedia.length > 0)
    ) {
      await this.enforceAiPostModeration({
        currentUser,
        actionType: PostModerationReviewActionType.UPDATE,
        targetPostId: post.id,
        content: nextContent,
        visibility: nextVisibility,
        media: nextMedia,
        taggedUserIds: nextTaggedUserIds,
        mentions: dto.mentions,
      });
    }

    post.content = nextContent;
    post.visibility = nextVisibility;
    post.media = nextMedia;
    post.taggedUserIds =
      nextTaggedUserIds.length > 0 ? nextTaggedUserIds : null;

    let groupPendingAfterEdit: Group | null = null;
    let decrementedGroupPostsCount = false;
    if (post.groupId && this.groupRepository && this.groupMemberRepository) {
      const group = await this.groupRepository.findOne({
        where: { id: post.groupId },
      });
      if (!group) {
        throw new NotFoundException('Không tìm thấy hội nhóm của bài viết');
      }
      if (group.isLocked) {
        throw new ForbiddenException(
          'Hội nhóm hiện đang bị tạm khóa, không thể chỉnh sửa bài viết',
        );
      }
      const membership = await this.groupMemberRepository.findOne({
        where: {
          groupId: group.id,
          userId: currentUser.id,
          status: GroupMemberStatus.APPROVED,
        },
      });
      const isGroupAdmin =
        membership?.role === GroupMemberRole.OWNER ||
        membership?.role === GroupMemberRole.ADMIN;
      if (
        group.requirePostApproval &&
        !isGroupAdmin &&
        (hasContentChanged || hasMediaChanged)
      ) {
        if (post.groupApprovalStatus === GroupPostApprovalStatus.APPROVED) {
          decrementedGroupPostsCount = true;
        }
        post.groupApprovalStatus = GroupPostApprovalStatus.PENDING;
        post.groupPinnedAt = null;
        groupPendingAfterEdit = group;
      }
    }

    // Nội dung đổi thì xếp lại vào hàng chờ gắn chủ đề AI.
    const topicFields = resolveTopicFields(nextContent, post.contentHash);
    if (topicFields) {
      post.contentHash = topicFields.contentHash;
      post.topicsStatus = topicFields.topicsStatus;
      post.topicsAttempts = 0;
    }

    const { saved, mentionSync } = await this.runInTransaction(
      async (manager) => {
        const postRepo = manager
          ? manager.getRepository(Post)
          : this.postRepository;
        const savedPost = await postRepo.save(post);
        if (decrementedGroupPostsCount && savedPost.groupId) {
          const groupRepo = manager
            ? manager.getRepository(Group)
            : this.groupRepository!;
          await groupRepo
            .createQueryBuilder()
            .update(Group)
            .set({ postsCount: () => 'GREATEST("postsCount" - 1, 0)' })
            .where('id = :groupId', { groupId: savedPost.groupId })
            .execute();
        }

        if (this.hashtagsService) {
          await this.hashtagsService.syncPostHashtags(
            manager ?? null,
            savedPost.id,
            nextContent,
          );
          const mentionsResult =
            dto.mentions !== undefined
              ? await this.hashtagsService.syncPostMentions(
                  manager ?? null,
                  savedPost.id,
                  nextContent,
                  dto.mentions,
                  currentUser.id,
                )
              : { allUserIds: [], newlyAddedUserIds: [] };
          return { saved: savedPost, mentionSync: mentionsResult };
        }

        return {
          saved: savedPost,
          mentionSync: { allUserIds: [], newlyAddedUserIds: [] },
        };
      },
    );

    if (mentionSync.newlyAddedUserIds.length > 0) {
      const actorName = post.author?.fullName?.trim() || 'Người dùng Lyora';
      await this.notifyPostMentions({
        postId: saved.id,
        postAuthorId: currentUser.id,
        visibility: saved.visibility,
        content: nextContent,
        actorId: currentUser.id,
        actorName,
        mentionedUserIds: mentionSync.newlyAddedUserIds,
      });
    }

    if (groupPendingAfterEdit) {
      await this.notifyGroupAdminsAboutPendingPost({
        group: groupPendingAfterEdit,
        postId: saved.id,
        authorId: currentUser.id,
        authorName: post.author?.fullName?.trim() || 'Thành viên nhóm',
        content: nextContent,
      });
    }

    const [response] = await this.toResponses(
      [await this.getPostOrThrow(saved.id)],
      currentUser,
    );
    return response;
  }

  async findAllPaginated(
    currentUser: AuthenticatedUser | undefined,
    query: PostQueryDto,
  ): Promise<PaginatedPosts> {
    const { page, limit } = query;
    const isGuest = !currentUser;
    const filter = isGuest ? 'all' : query.filter;
    const effectiveQuery: PostQueryDto = isGuest
      ? {
          ...query,
          filter: 'all',
          sort: query.sort === 'recommended' ? 'latest' : query.sort,
        }
      : query;

    if (filter === 'saved' && !this.postBookmarkRepository) {
      throw new NotImplementedException(
        'Tính năng bài viết đã lưu hiện chưa được hỗ trợ trên hệ thống',
      );
    }

    if (query.groupId) {
      await this.assertCanBrowseGroupPosts(currentUser, query.groupId);
    }

    const isAdmin = isAdminRole(currentUser?.role);
    const [friendIds, joinedGroupIds, blockedUserIds] = currentUser
      ? await Promise.all([
          this.getAcceptedFriendIds(currentUser.id),
          this.getApprovedGroupIds(currentUser.id),
          !isAdmin && this.userBlocksService
            ? this.userBlocksService.getAllBlockedRelationUserIds(
                currentUser.id,
              )
            : Promise.resolve<string[]>([]),
        ])
      : [[], [], []];

    if (
      currentUser &&
      query.authorId &&
      !isAdmin &&
      blockedUserIds.includes(query.authorId)
    ) {
      return {
        items: [],
        meta: new PaginationMetaDto(page, limit, 0),
      };
    }

    if (filter === 'friends' && friendIds.length === 0) {
      return {
        items: [],
        meta: new PaginationMetaDto(page, limit, 0),
      };
    }

    if (filter === 'groups' && joinedGroupIds.length === 0) {
      return {
        items: [],
        meta: new PaginationMetaDto(page, limit, 0),
      };
    }

    const normalizedHashtag = query.hashtag?.trim()
      ? normalizeHashtagName(query.hashtag)
      : '';

    if (
      normalizedHashtag &&
      this.hashtagsService &&
      (await this.hashtagsService.isHashtagBlocked(normalizedHashtag))
    ) {
      return {
        items: [],
        meta: new PaginationMetaDto(page, limit, 0),
      };
    }

    if (currentUser && (await this.shouldUseRecommendedFeed(effectiveQuery))) {
      return this.findRecommendedPaginated(
        currentUser,
        effectiveQuery,
        friendIds,
        joinedGroupIds,
        blockedUserIds,
      );
    }

    const qb = this.buildVisiblePostsQuery(
      currentUser,
      effectiveQuery,
      friendIds,
      joinedGroupIds,
      blockedUserIds,
    );

    if (filter === 'saved') {
      // Chỉ lấy bài người xem đã lưu, bài lưu gần nhất lên đầu.
      qb.andWhere(
        'EXISTS (SELECT 1 FROM "post_bookmarks" pbf WHERE pbf."postId" = post."id" AND pbf."userId" = :bookmarkOwnerId AND pbf."deletedAt" IS NULL)',
        { bookmarkOwnerId: currentUser?.id },
      )
        .addSelect(
          '(SELECT MAX(pbo."createdAt") FROM "post_bookmarks" pbo WHERE pbo."postId" = post."id" AND pbo."userId" = :bookmarkOwnerId AND pbo."deletedAt" IS NULL)',
          'bookmarked_at',
        )
        .orderBy('bookmarked_at', 'DESC')
        .addOrderBy('post.createdAt', 'DESC');
    } else if (effectiveQuery.sort === 'popular') {
      qb.addSelect(
        '(post."reactionsCount" + post."commentsCount" * 2 + post."sharesCount" * 3)',
        'popularity_score',
      )
        .orderBy('popularity_score', 'DESC')
        .addOrderBy('post.createdAt', 'DESC');
    } else if (query.groupId) {
      qb.orderBy('post.groupPinnedAt', 'DESC', 'NULLS LAST').addOrderBy(
        'post.createdAt',
        'DESC',
      );
    } else {
      qb.orderBy('post.createdAt', 'DESC');
    }

    const [posts, totalItems] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      items: await this.toResponses(posts, currentUser),
      meta: new PaginationMetaDto(page, limit, totalItems),
    };
  }

  /**
   * Bảng tin đề xuất chỉ dùng cho trang chủ: filter all/friends và không có bộ lọc
   * nào khác. Mọi trường hợp còn lại (hồ sơ, tìm kiếm, video, admin) giữ thứ tự mới nhất.
   */
  private async shouldUseRecommendedFeed(
    query: PostQueryDto,
  ): Promise<boolean> {
    const filter = query.filter ?? 'all';
    if (
      !this.feedRankingService ||
      query.sort !== 'recommended' ||
      (filter !== 'all' && filter !== 'friends') ||
      query.groupId ||
      query.authorId ||
      query.search?.trim() ||
      query.hashtag?.trim() ||
      query.visibility ||
      query.mediaType
    ) {
      return false;
    }
    if (typeof this.feedRankingService.isRankingEnabled === 'function') {
      return this.feedRankingService.isRankingEnabled();
    }
    return Boolean(this.feedRankingService.isEnabled);
  }

  /**
   * Lấy một trang bảng tin đề xuất. Thứ tự được "đóng băng" trong snapshot (cache 10 phút
   * mỗi người dùng) nên lật trang không bị trùng hay sót bài dù điểm số thay đổi.
   * Mỗi trang vẫn lọc lại quyền xem/kiểm duyệt để không lộ bài vừa bị ẩn hoặc xóa.
   */
  private async findRecommendedPaginated(
    currentUser: AuthenticatedUser,
    query: PostQueryDto,
    friendIds: string[],
    joinedGroupIds: string[] = [],
    blockedUserIds: string[] = [],
  ): Promise<PaginatedPosts> {
    const ranking = this.feedRankingService!;
    const { page, limit } = query;
    const scope = query.filter === 'friends' ? 'friends' : 'all';

    let snapshot = await ranking.getSnapshot(currentUser.id, scope);
    // Trang 1 với snapshot đã cũ (tải lại trang) thì dựng lại để thấy bài mới;
    // các trang sau luôn đọc tiếp snapshot cũ để không trùng/sót bài khi cuộn.
    const isStaleFirstPage =
      page === 1 &&
      snapshot !== null &&
      Date.now() - snapshot.builtAt > FEED_SNAPSHOT_REFRESH_SECONDS * 1000;
    if (!snapshot || isStaleFirstPage) {
      const windowStart = new Date(
        Date.now() - FEED_CANDIDATE_WINDOW_DAYS * 24 * 3_600_000,
      );
      const candidates = await this.buildVisiblePostsQuery(
        currentUser,
        query,
        friendIds,
        joinedGroupIds,
        blockedUserIds,
      )
        .andWhere(
          '(post.groupId IS NULL OR post.groupApprovalStatus = :approvedRecommendedGroupStatus)',
          { approvedRecommendedGroupStatus: GroupPostApprovalStatus.APPROVED },
        )
        .andWhere('post.createdAt >= :feedSince', { feedSince: windowStart })
        .orderBy('post.createdAt', 'DESC')
        .take(FEED_CANDIDATE_LIMIT)
        .getMany();

      const eligibleCandidates = candidates.filter(
        (post) =>
          !post.groupId ||
          post.groupApprovalStatus === GroupPostApprovalStatus.APPROVED,
      );

      // Ranh giới giữa phần được xếp hạng và phần "mới nhất" phía sau.
      const olderThan =
        candidates.length >= FEED_CANDIDATE_LIMIT
          ? candidates[candidates.length - 1].createdAt
          : windowStart;
      const olderCount = await this.buildVisiblePostsQuery(
        currentUser,
        query,
        friendIds,
        joinedGroupIds,
        blockedUserIds,
      )
        .andWhere(
          '(post.groupId IS NULL OR post.groupApprovalStatus = :approvedRecommendedGroupStatus)',
          { approvedRecommendedGroupStatus: GroupPostApprovalStatus.APPROVED },
        )
        .andWhere('post.createdAt < :feedOlderThan', {
          feedOlderThan: olderThan,
        })
        .getCount();

      const ids = await ranking.rank(
        currentUser.id,
        friendIds,
        eligibleCandidates,
      );
      snapshot = {
        ids,
        builtAt: Date.now(),
        olderThan: olderThan.getTime(),
        olderCount,
      };
      await ranking.saveSnapshot(currentUser.id, scope, snapshot);
    }

    const rankedIds = snapshot.ids;
    const olderCount = snapshot.olderCount ?? 0;
    const totalItems = rankedIds.length + olderCount;
    const start = (page - 1) * limit;
    const end = page * limit;

    // Phần 1: bài trong snapshot xếp hạng.
    const pageIds = rankedIds.slice(start, end);
    let ordered: Post[] = [];
    if (pageIds.length > 0) {
      const posts = await this.buildVisiblePostsQuery(
        currentUser,
        query,
        friendIds,
        joinedGroupIds,
        blockedUserIds,
      )
        .andWhere(
          '(post.groupId IS NULL OR post.groupApprovalStatus = :approvedRecommendedGroupStatus)',
          { approvedRecommendedGroupStatus: GroupPostApprovalStatus.APPROVED },
        )
        .andWhere('post.id IN (:...feedPageIds)', { feedPageIds: pageIds })
        .getMany();
      const byId = new Map(posts.map((post) => [post.id, post]));
      ordered = pageIds
        .map((id) => byId.get(id))
        .filter((post): post is Post => Boolean(post));
    }

    // Phần 2: hết bài xếp hạng thì nối tiếp bằng bài cũ hơn theo thứ tự mới nhất,
    // để người dùng cuộn mãi vẫn có nội dung.
    if (end > rankedIds.length && olderCount > 0 && snapshot.olderThan) {
      const olderOffset = Math.max(0, start - rankedIds.length);
      const olderTake = end - Math.max(start, rankedIds.length);
      const olderPosts = await this.buildVisiblePostsQuery(
        currentUser,
        query,
        friendIds,
        joinedGroupIds,
        blockedUserIds,
      )
        .andWhere(
          '(post.groupId IS NULL OR post.groupApprovalStatus = :approvedRecommendedGroupStatus)',
          { approvedRecommendedGroupStatus: GroupPostApprovalStatus.APPROVED },
        )
        .andWhere('post.createdAt < :feedOlderThan', {
          feedOlderThan: new Date(snapshot.olderThan),
        })
        .orderBy('post.createdAt', 'DESC')
        .skip(olderOffset)
        .take(olderTake)
        .getMany();
      ordered = [...ordered, ...olderPosts];
    }

    await ranking.markSeen(
      currentUser.id,
      ordered.map((post) => post.id),
    );

    return {
      items: await this.toResponses(ordered, currentUser),
      meta: new PaginationMetaDto(page, limit, totalItems),
    };
  }

  /** Điều kiện quyền xem + bộ lọc dùng chung cho bảng tin mới nhất và đề xuất. */
  private buildVisiblePostsQuery(
    currentUser: AuthenticatedUser | undefined,
    query: PostQueryDto,
    friendIds: string[],
    joinedGroupIds: string[] = [],
    blockedUserIds: string[] = [],
  ): SelectQueryBuilder<Post> {
    const { search, visibility, authorId, filter, mediaType, groupId } = query;
    const isAdmin = isAdminRole(currentUser?.role);

    const qb = this.postRepository
      .createQueryBuilder('post')
      .leftJoinAndSelect('post.author', 'author');

    if (!currentUser) {
      if (groupId) {
        qb.where('post.groupId = :targetGroupId', {
          targetGroupId: groupId,
        }).andWhere('post.groupApprovalStatus = :approvedGroupPostStatus', {
          approvedGroupPostStatus: GroupPostApprovalStatus.APPROVED,
        });
      } else if (this.groupRepository) {
        qb.where(
          new Brackets((guestScope) => {
            guestScope
              .where(
                '(post.groupId IS NULL AND post.visibility = :publicVisibility)',
                { publicVisibility: PostVisibility.PUBLIC },
              )
              .orWhere(
                `(post.groupId IS NOT NULL AND post.groupApprovalStatus = :approvedGroupPostStatus AND EXISTS (
                  SELECT 1 FROM "groups" gp
                  WHERE gp."id" = post."groupId"
                    AND gp."deletedAt" IS NULL
                    AND gp."privacy" = :publicGroupPrivacy
                    AND gp."isLocked" = false
                ))`,
                {
                  approvedGroupPostStatus: GroupPostApprovalStatus.APPROVED,
                  publicGroupPrivacy: GroupPrivacy.PUBLIC,
                },
              );
          }),
        );
      } else {
        qb.where('post.visibility = :publicVisibility', {
          publicVisibility: PostVisibility.PUBLIC,
        });
      }
    } else if (groupId) {
      qb.where('post.groupId = :targetGroupId', {
        targetGroupId: groupId,
      }).andWhere(
        new Brackets((groupApprovalScope) => {
          groupApprovalScope
            .where('post.groupApprovalStatus = :approvedGroupPostStatus', {
              approvedGroupPostStatus: GroupPostApprovalStatus.APPROVED,
            })
            .orWhere(
              '(post.groupApprovalStatus = :pendingGroupPostStatus AND post.authorId = :pendingAuthorId)',
              {
                pendingGroupPostStatus: GroupPostApprovalStatus.PENDING,
                pendingAuthorId: currentUser.id,
              },
            );
        }),
      );
    } else if (filter === 'groups') {
      if (joinedGroupIds.length === 0) {
        qb.where('1 = 0');
      } else {
        qb.where('post.groupId IN (:...joinedGroupIds)', {
          joinedGroupIds,
        }).andWhere('post.groupApprovalStatus = :approvedGroupPostStatus', {
          approvedGroupPostStatus: GroupPostApprovalStatus.APPROVED,
        });
      }
    } else if (filter === 'mine') {
      qb.where('post.authorId = :me', { me: currentUser.id });
      if (this.groupRepository) {
        qb.andWhere(
          '(post.groupId IS NULL OR post.groupApprovalStatus = :approvedGroupPostStatus)',
          { approvedGroupPostStatus: GroupPostApprovalStatus.APPROVED },
        );
      }
    } else if (filter === 'friends') {
      qb.where('post.authorId IN (:...friendIds)', { friendIds }).andWhere(
        'post.visibility IN (:...friendVisibilities)',
        {
          friendVisibilities: [PostVisibility.PUBLIC, PostVisibility.FRIENDS],
        },
      );
      if (this.groupRepository) {
        qb.andWhere('post.groupId IS NULL');
      }
    } else if (isAdmin && authorId) {
      // Quản trị viên xem toàn bộ bài viết của một người dùng cụ thể phục vụ kiểm duyệt
      qb.where('post.authorId = :authorId', { authorId });
    } else if (this.groupRepository) {
      qb.where(
        new Brackets((visibleScope) => {
          visibleScope
            .where(
              '(post.groupId IS NULL AND post.visibility = :publicVisibility)',
              {
                publicVisibility: PostVisibility.PUBLIC,
              },
            )
            .orWhere('(post.groupId IS NULL AND post.authorId = :me)', {
              me: currentUser.id,
            });

          if (friendIds.length > 0) {
            visibleScope.orWhere(
              '(post.groupId IS NULL AND post.visibility = :friendsVisibility AND post.authorId IN (:...friendIds))',
              {
                friendsVisibility: PostVisibility.FRIENDS,
                friendIds,
              },
            );
          }

          if (authorId) {
            // Trên trang cá nhân người dùng: hiện bài nhóm đã duyệt nếu nhóm công khai hoặc người xem đã tham gia nhóm
            visibleScope.orWhere(
              `(post.groupId IS NOT NULL AND post.groupApprovalStatus = :approvedGroupPostStatus AND EXISTS (
                SELECT 1 FROM "groups" gp
                WHERE gp."id" = post."groupId"
                  AND gp."deletedAt" IS NULL
                  AND (gp."privacy" = :publicGroupPrivacy${
                    joinedGroupIds.length > 0
                      ? ' OR gp."id" IN (:...joinedGroupIds)'
                      : ''
                  })
              ))`,
              {
                approvedGroupPostStatus: GroupPostApprovalStatus.APPROVED,
                publicGroupPrivacy: GroupPrivacy.PUBLIC,
                ...(joinedGroupIds.length > 0 ? { joinedGroupIds } : {}),
              },
            );
          } else if (joinedGroupIds.length > 0) {
            // Trên trang chủ Client: hiện bài đã duyệt từ các hội nhóm đã tham gia
            visibleScope.orWhere(
              '(post.groupId IN (:...joinedGroupIds) AND post.groupApprovalStatus = :approvedGroupPostStatus)',
              {
                joinedGroupIds,
                approvedGroupPostStatus: GroupPostApprovalStatus.APPROVED,
              },
            );
          }
        }),
      );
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

    if (this.groupRepository) {
      qb.andWhere(
        currentUser
          ? '(post.groupId IS NULL OR EXISTS (SELECT 1 FROM "groups" grp WHERE grp."id" = post."groupId" AND grp."deletedAt" IS NULL))'
          : '(post.groupId IS NULL OR EXISTS (SELECT 1 FROM "groups" grp WHERE grp."id" = post."groupId" AND grp."deletedAt" IS NULL AND grp."privacy" = :guestPublicGroupPrivacy AND grp."isLocked" = false))',
        currentUser ? {} : { guestPublicGroupPrivacy: GroupPrivacy.PUBLIC },
      );
    }

    qb.andWhere(
      '(post.groupApprovalStatus IS NULL OR post.groupApprovalStatus != :rejectedGroupPostStatus)',
      { rejectedGroupPostStatus: GroupPostApprovalStatus.REJECTED },
    );

    const isAdminProfileView = isAdmin && Boolean(authorId);

    // Ẩn toàn bộ bài viết của người có quan hệ chặn 2 chiều (ngoại trừ Admin kiểm duyệt)
    if (currentUser && !isAdmin && blockedUserIds.length > 0) {
      qb.andWhere('post.authorId NOT IN (:...blockedAuthorIds)', {
        blockedAuthorIds: blockedUserIds,
      });
    }

    // Bài người xem đã bấm "Ẩn bài viết này" không hiện lại trên bảng tin/tìm kiếm/video.
    // Trang cá nhân (có authorId) và bài của chính mình vẫn hiện đầy đủ.
    if (
      currentUser &&
      (filter === 'all' || filter === 'friends' || !filter) &&
      !authorId
    ) {
      qb.andWhere(
        `post.id NOT IN (SELECT feedback."postId" FROM "post_feedback" feedback WHERE feedback."userId" = :feedbackViewerId AND feedback."type" = :feedbackHideType AND feedback."deletedAt" IS NULL)`,
        {
          feedbackViewerId: currentUser.id,
          feedbackHideType: PostFeedbackType.HIDE,
        },
      );
    }

    if (!isAdminProfileView) {
      if (currentUser) {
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
      } else {
        qb.andWhere('post.moderationStatus = :activeModerationStatus', {
          activeModerationStatus: PostModerationStatus.ACTIVE,
        });
      }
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
    const hashtagKeyword = query.hashtag?.trim()
      ? normalizeHashtagName(query.hashtag)
      : '';
    if (hashtagKeyword) {
      qb.andWhere(
        `EXISTS (
          SELECT 1
          FROM "post_hashtags" ph
          INNER JOIN "hashtags" hf ON hf."id" = ph."hashtag_id"
          WHERE ph."post_id" = post."id"
            AND hf."normalized_name" = :hashtagKeyword
            AND hf."status" != :blockedHashtagStatus
            AND hf."deletedAt" IS NULL
        )`,
        {
          hashtagKeyword,
          blockedHashtagStatus: 'BLOCKED',
        },
      );
    }

    return qb;
  }

  async getMyActivity(
    currentUser: AuthenticatedUser,
    query: MyActivityQueryDto,
  ): Promise<PaginatedMyActivity> {
    const page = query.page ?? 1;
    const limit = Math.min(Math.max(query.limit ?? 15, 1), 50);
    const isAdmin = isAdminRole(currentUser.role);

    const [friendIds, joinedGroupIds, blockedUserIds] = await Promise.all([
      this.getAcceptedFriendIds(currentUser.id),
      this.getApprovedGroupIds(currentUser.id),
      !isAdmin && this.userBlocksService
        ? this.userBlocksService.getAllBlockedRelationUserIds(currentUser.id)
        : Promise.resolve<string[]>([]),
    ]);

    const applyVisibility = <T extends object>(qb: SelectQueryBuilder<T>) => {
      if (isAdmin) return qb;

      qb.andWhere(
        new Brackets((modScope) => {
          modScope
            .where('post.moderationStatus = :activityActiveStatus', {
              activityActiveStatus: PostModerationStatus.ACTIVE,
            })
            .orWhere('post.authorId = :activityViewerId', {
              activityViewerId: currentUser.id,
            });
        }),
      );

      if (blockedUserIds.length > 0) {
        qb.andWhere('post.authorId NOT IN (:...activityBlockedUserIds)', {
          activityBlockedUserIds: blockedUserIds,
        });
      }

      qb.andWhere(
        new Brackets((visScope) => {
          visScope.where(
            '(post.groupId IS NULL AND (post.visibility = :activityPublicVis OR post.authorId = :activityViewerId))',
            {
              activityPublicVis: PostVisibility.PUBLIC,
              activityViewerId: currentUser.id,
            },
          );

          if (friendIds.length > 0) {
            visScope.orWhere(
              '(post.groupId IS NULL AND post.visibility = :activityFriendsVis AND post.authorId IN (:...activityFriendIds))',
              {
                activityFriendsVis: PostVisibility.FRIENDS,
                activityFriendIds: friendIds,
              },
            );
          }

          if (this.groupRepository) {
            visScope.orWhere(
              `(post.groupId IS NOT NULL
                AND (post.groupApprovalStatus = :activityApprovedGroupStatus OR post.authorId = :activityViewerId)
                AND EXISTS (
                  SELECT 1 FROM "groups" gp
                  WHERE gp."id" = post."groupId"
                    AND gp."deletedAt" IS NULL
                    AND (gp."privacy" = :activityPublicGroupPrivacy${
                      joinedGroupIds.length > 0
                        ? ' OR gp."id" IN (:...activityJoinedGroupIds)'
                        : ''
                    })
                ))`,
              {
                activityApprovedGroupStatus: GroupPostApprovalStatus.APPROVED,
                activityViewerId: currentUser.id,
                activityPublicGroupPrivacy: GroupPrivacy.PUBLIC,
                ...(joinedGroupIds.length > 0
                  ? { activityJoinedGroupIds: joinedGroupIds }
                  : {}),
              },
            );
          }
        }),
      );

      return qb;
    };

    const toPostSummary = (post: Post): ActivityPostSummaryResponse => {
      const firstMedia =
        Array.isArray(post.media) && post.media.length > 0
          ? post.media[0]
          : null;
      return {
        id: post.id,
        content: post.content,
        author: {
          id: post.author?.id ?? post.authorId,
          fullName: post.author?.fullName ?? 'Người dùng Lyora',
          avatarUrl: post.author?.avatarUrl ?? null,
        },
        visibility: post.visibility,
        mediaPreviewUrl: firstMedia?.url ?? null,
        mediaType: firstMedia?.type ?? null,
        reactionsCount: post.reactionsCount ?? 0,
        commentsCount: post.commentsCount ?? 0,
        sharesCount: post.sharesCount ?? 0,
        createdAt: post.createdAt.toISOString(),
      };
    };

    if (query.type === 'reacted') {
      const qb = this.postReactionRepository
        .createQueryBuilder('reaction')
        .innerJoinAndSelect('reaction.post', 'post')
        .leftJoinAndSelect('post.author', 'author')
        .where('reaction.userId = :viewerId', { viewerId: currentUser.id });
      applyVisibility(qb);
      const [rows, totalItems] = await qb
        .orderBy('reaction.createdAt', 'DESC')
        .addOrderBy('reaction.id', 'DESC')
        .skip((page - 1) * limit)
        .take(limit)
        .getManyAndCount();

      const items: MyActivityItemResponse[] = rows.map((row) => ({
        id: row.id,
        type: 'REACTED',
        reactionType: row.type,
        createdAt: row.createdAt.toISOString(),
        post: toPostSummary(row.post),
      }));
      return { items, meta: new PaginationMetaDto(page, limit, totalItems) };
    }

    if (query.type === 'commented') {
      const qb = this.postCommentRepository
        .createQueryBuilder('comment')
        .innerJoinAndSelect('comment.post', 'post')
        .leftJoinAndSelect('post.author', 'author')
        .where('comment.authorId = :viewerId', { viewerId: currentUser.id });
      applyVisibility(qb);
      const [rows, totalItems] = await qb
        .orderBy('comment.createdAt', 'DESC')
        .addOrderBy('comment.id', 'DESC')
        .skip((page - 1) * limit)
        .take(limit)
        .getManyAndCount();

      const items: MyActivityItemResponse[] = rows.map((row) => ({
        id: row.id,
        type: 'COMMENTED',
        commentId: row.id,
        commentContent: row.content,
        createdAt: row.createdAt.toISOString(),
        post: toPostSummary(row.post),
      }));
      return { items, meta: new PaginationMetaDto(page, limit, totalItems) };
    }

    if (query.type === 'saved') {
      if (!this.postBookmarkRepository) {
        return { items: [], meta: new PaginationMetaDto(page, limit, 0) };
      }
      const qb = this.postBookmarkRepository
        .createQueryBuilder('bookmark')
        .innerJoinAndSelect('bookmark.post', 'post')
        .leftJoinAndSelect('post.author', 'author')
        .where('bookmark.userId = :viewerId', { viewerId: currentUser.id });
      applyVisibility(qb);
      const [rows, totalItems] = await qb
        .orderBy('bookmark.createdAt', 'DESC')
        .addOrderBy('bookmark.id', 'DESC')
        .skip((page - 1) * limit)
        .take(limit)
        .getManyAndCount();

      const items: MyActivityItemResponse[] = rows.map((row) => ({
        id: row.id,
        type: 'SAVED',
        createdAt: row.createdAt.toISOString(),
        post: toPostSummary(row.post),
      }));
      return { items, meta: new PaginationMetaDto(page, limit, totalItems) };
    }

    if (!this.postShareRepository) {
      return { items: [], meta: new PaginationMetaDto(page, limit, 0) };
    }

    const qb = this.postShareRepository
      .createQueryBuilder('share')
      .innerJoinAndSelect('share.post', 'post')
      .leftJoinAndSelect('post.author', 'author')
      .where('share.userId = :viewerId', { viewerId: currentUser.id });
    applyVisibility(qb);
    const [rows, totalItems] = await qb
      .orderBy('share.createdAt', 'DESC')
      .addOrderBy('share.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const items: MyActivityItemResponse[] = rows.map((row) => ({
      id: row.id,
      type: 'SHARED',
      shareMode: row.shareMode ?? PostShareMode.LINK,
      sharedPostCopyId: row.sharedPostCopyId ?? null,
      createdAt: row.createdAt.toISOString(),
      post: toPostSummary(row.post),
    }));
    return { items, meta: new PaginationMetaDto(page, limit, totalItems) };
  }

  async findOne(
    currentUser: AuthenticatedUser | undefined,
    id: string,
  ): Promise<PostResponse> {
    const post = await this.assertCanViewPost(currentUser, id);
    const [response] = await this.toResponses([post], currentUser);
    return response;
  }

  async getPostComments(
    currentUser: AuthenticatedUser | undefined,
    postId: string,
    query: PostCommentsQueryDto,
  ): Promise<PaginatedPostComments> {
    const post = await this.assertCanViewPost(currentUser, postId);
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const isAdmin = isAdminRole(currentUser?.role);
    const blockedUserIds =
      currentUser && !isAdmin && this.userBlocksService
        ? await this.userBlocksService.getAllBlockedRelationUserIds(
            currentUser.id,
          )
        : [];

    const [rootComments, totalRoots] =
      await this.postCommentRepository.findAndCount({
        where: {
          postId: post.id,
          parentId: IsNull(),
          ...(blockedUserIds.length > 0
            ? { authorId: Not(In(blockedUserIds)) }
            : {}),
        },
        relations: { author: true },
        order: { createdAt: 'ASC' },
        skip: (page - 1) * limit,
        take: limit,
      });

    const rootIds = rootComments.map((item) => item.id);
    const replies =
      rootIds.length > 0
        ? await this.postCommentRepository.find({
            where: {
              postId: post.id,
              parentId: In(rootIds),
              ...(blockedUserIds.length > 0
                ? { authorId: Not(In(blockedUserIds)) }
                : {}),
            },
            relations: { author: true },
            order: { createdAt: 'ASC' },
          })
        : [];

    const combined = [...rootComments, ...replies];
    const commentIds = combined.map((comment) => comment.id);
    const [commentReactionsSummary, commentMentionsMap] = await Promise.all([
      this.getCommentReactionsSummary(
        commentIds,
        currentUser?.id,
        blockedUserIds,
      ),
      this.hashtagsService
        ? this.hashtagsService.loadMentionsByCommentIds(commentIds)
        : Promise.resolve(new Map<string, MentionResponseItem[]>()),
    ]);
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
      mentions: commentMentionsMap.get(comment.id) ?? [],
      media: comment.media ?? null,
      reactionCount:
        commentReactionsSummary.totalByComment.get(comment.id) ??
        comment.reactionsCount ??
        0,
      reactionBreakdown:
        commentReactionsSummary.breakdownByComment.get(comment.id) ??
        createEmptyReactionBreakdown(),
      userReaction:
        commentReactionsSummary.userReactionByComment.get(comment.id) ?? null,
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
        where: { role: In([...ADMIN_ROLES]), isActive: true },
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
    if (post.groupApprovalStatus === GroupPostApprovalStatus.PENDING) {
      throw new BadRequestException(
        'Bài viết đang chờ quản trị viên nhóm duyệt, chưa thể tương tác',
      );
    }
    if (post.groupApprovalStatus === GroupPostApprovalStatus.REJECTED) {
      throw new BadRequestException(
        'Bài viết đã bị quản trị viên nhóm từ chối, chưa thể tương tác',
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

    if (
      shouldNotify &&
      dto.reactionType &&
      this.notificationsService &&
      post.authorId !== currentUser.id
    ) {
      try {
        const actor = await this.userRepository.findOne({
          select: { id: true, fullName: true },
          where: { id: currentUser.id },
        });
        const actorName = actor?.fullName?.trim() || 'Người dùng Lyora';
        const hasVideo = (post.media ?? []).some(
          (item) => item.type === PostMediaType.VIDEO,
        );
        const targetPath = hasVideo
          ? `/videos?post=${post.id}`
          : `/post/${post.id}`;

        await this.notificationsService.createPostInteractionNotice({
          recipientId: post.authorId,
          actorId: currentUser.id,
          type: NotificationType.POST_REACTED,
          title: `${actorName} đã bày tỏ cảm xúc ${getReactionLabelVi(dto.reactionType)} về bài viết của bạn`,
          description: `Bài viết: ${summarizeAppealPostExcerpt(post.content)}`,
          targetPath,
        });
      } catch (err) {
        this.logger.warn(
          `Không thể gửi thông báo tương tác bài viết (${NotificationType.POST_REACTED}): ${(err as Error).message}`,
        );
      }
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
    if (post.groupApprovalStatus === GroupPostApprovalStatus.PENDING) {
      throw new BadRequestException(
        'Bài viết đang chờ quản trị viên nhóm duyệt, chưa thể bình luận',
      );
    }
    if (post.groupApprovalStatus === GroupPostApprovalStatus.REJECTED) {
      throw new BadRequestException(
        'Bài viết đã bị quản trị viên nhóm từ chối, không thể bình luận',
      );
    }

    const {
      created: savedComment,
      parentComment,
      mentionedUserIds,
    } = await this.runInTransaction(async (manager) => {
      const commentRepo = manager
        ? manager.getRepository(PostComment)
        : this.postCommentRepository;
      const postRepo = manager
        ? manager.getRepository(Post)
        : this.postRepository;

      let targetParent: PostComment | null = null;
      if (dto.parentId) {
        targetParent = await commentRepo.findOne({
          where: { id: dto.parentId, postId: post.id },
        });
        if (!targetParent) {
          throw new BadRequestException('Bình luận gốc không tồn tại');
        }
      }

      const resolvedParentId = targetParent
        ? (targetParent.parentId ?? targetParent.id)
        : null;

      const created = await commentRepo.save(
        commentRepo.create({
          postId: post.id,
          authorId: currentUser.id,
          parentId: resolvedParentId,
          content,
          media,
        }),
      );

      const mentionedIds = this.hashtagsService
        ? await this.hashtagsService.syncCommentMentions(
            manager ?? null,
            created.id,
            content,
            dto.mentions,
            currentUser.id,
          )
        : [];

      const commentsCount = await commentRepo.count({
        where: { postId: post.id },
      });
      await postRepo.update(post.id, { commentsCount });

      return {
        created,
        parentComment: targetParent,
        mentionedUserIds: mentionedIds,
      };
    });

    const [author, commentMentionsMap] = await Promise.all([
      savedComment.author
        ? Promise.resolve(savedComment.author)
        : this.userRepository.findOne({
            where: { id: currentUser.id },
          }),
      this.hashtagsService && mentionedUserIds.length > 0
        ? this.hashtagsService.loadMentionsByCommentIds([savedComment.id])
        : Promise.resolve(new Map<string, MentionResponseItem[]>()),
    ]);

    if (this.notificationsService) {
      const actorName = author?.fullName?.trim() || 'Người dùng Lyora';
      const commentExcerpt = content
        ? summarizeAppealPostExcerpt(content)
        : media?.type === PostMediaType.VIDEO
          ? 'đã gửi một video ngắn'
          : 'đã gửi một hình ảnh';

      const notices: Promise<unknown>[] = [];
      const alreadyNotifiedRecipients = new Set<string>();
      if (parentComment && parentComment.authorId !== currentUser.id) {
        alreadyNotifiedRecipients.add(parentComment.authorId);
        notices.push(
          this.notificationsService.createPostInteractionNotice({
            recipientId: parentComment.authorId,
            actorId: currentUser.id,
            type: NotificationType.COMMENT_REPLIED,
            title: `${actorName} đã trả lời bình luận của bạn`,
            description: `Nội dung: ${commentExcerpt}`,
            targetPath: `/post/${post.id}`,
          }),
        );
      }

      if (
        post.authorId !== currentUser.id &&
        (!parentComment || parentComment.authorId !== post.authorId)
      ) {
        alreadyNotifiedRecipients.add(post.authorId);
        notices.push(
          this.notificationsService.createPostInteractionNotice({
            recipientId: post.authorId,
            actorId: currentUser.id,
            type: NotificationType.POST_COMMENTED,
            title: `${actorName} đã bình luận vào bài viết của bạn`,
            description: `Nội dung: ${commentExcerpt}`,
            targetPath: `/post/${post.id}`,
          }),
        );
      }

      const mentionRecipients = await this.filterViewableMentionRecipients(
        post.authorId,
        post.visibility,
        mentionedUserIds.filter((uid) => !alreadyNotifiedRecipients.has(uid)),
      );
      for (const recipientId of mentionRecipients) {
        notices.push(
          this.notificationsService.createPostInteractionNotice({
            recipientId,
            actorId: currentUser.id,
            type: NotificationType.COMMENT_MENTIONED,
            title: `${actorName} đã nhắc đến bạn trong một bình luận`,
            description: `Nội dung: ${commentExcerpt}`,
            targetPath: `/post/${post.id}`,
          }),
        );
      }

      if (notices.length > 0) {
        try {
          await Promise.all(notices);
        } catch (err) {
          this.logger.warn(
            `Không thể gửi thông báo bình luận bài viết: ${(err as Error).message}`,
          );
        }
      }
    }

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
      mentions: commentMentionsMap.get(savedComment.id) ?? [],
      media: savedComment.media ?? null,
      reactionCount: 0,
      reactionBreakdown: createEmptyReactionBreakdown(),
      userReaction: null,
      createdAt: (savedComment.createdAt ?? new Date()).toISOString(),
    };
  }

  async reactToComment(
    currentUser: AuthenticatedUser,
    postId: string,
    commentId: string,
    dto: ReactPostDto,
  ): Promise<PostCommentResponse> {
    if (!this.postCommentReactionRepository) {
      throw new NotImplementedException(
        'Tính năng bày tỏ cảm xúc bình luận hiện chưa sẵn sàng',
      );
    }

    if (!dto.reactionType) {
      throw new BadRequestException('Loại cảm xúc không hợp lệ');
    }
    const targetType = dto.reactionType;

    const post = await this.assertCanViewPost(currentUser, postId);
    if (post.moderationStatus === PostModerationStatus.HIDDEN) {
      throw new BadRequestException(
        'Không thể bày tỏ cảm xúc với bình luận của bài viết đang bị ẩn',
      );
    }

    if (!isUUID(commentId, '4')) {
      throw new NotFoundException('Không tìm thấy bình luận');
    }

    const comment = await this.postCommentRepository.findOne({
      where: { id: commentId, postId: post.id },
    });
    if (!comment) {
      throw new NotFoundException('Không tìm thấy bình luận');
    }

    const isCreated = await this.runInTransaction(async (manager) => {
      const commentReactionRepo = manager
        ? manager.getRepository(PostCommentReaction)
        : this.postCommentReactionRepository!;
      const commentRepo = manager
        ? manager.getRepository(PostComment)
        : this.postCommentRepository;

      const existing = await commentReactionRepo.findOne({
        where: { commentId: comment.id, userId: currentUser.id },
      });

      let createdNew = false;
      if (existing) {
        if (existing.type === targetType) {
          await commentReactionRepo.delete(existing.id);
        } else {
          existing.type = targetType;
          await commentReactionRepo.save(existing);
        }
      } else {
        await commentReactionRepo.save(
          commentReactionRepo.create({
            commentId: comment.id,
            userId: currentUser.id,
            type: targetType,
          }),
        );
        createdNew = true;
      }

      const reactionsCount = await commentReactionRepo.count({
        where: { commentId: comment.id },
      });
      await commentRepo.update(comment.id, { reactionsCount });
      return createdNew;
    });

    if (
      isCreated &&
      this.notificationsService &&
      comment.authorId !== currentUser.id
    ) {
      try {
        const actor = await this.userRepository.findOne({
          select: { id: true, fullName: true },
          where: { id: currentUser.id },
        });
        const actorName = actor?.fullName?.trim() || 'Người dùng Lyora';
        const commentExcerpt = comment.content?.trim()
          ? summarizeAppealPostExcerpt(comment.content)
          : 'bình luận đính kèm phương tiện';

        await this.notificationsService.createPostInteractionNotice({
          recipientId: comment.authorId,
          actorId: currentUser.id,
          type: NotificationType.COMMENT_REACTED,
          title: `${actorName} đã bày tỏ cảm xúc ${getReactionLabelVi(targetType)} về bình luận của bạn`,
          description: `Bình luận: ${commentExcerpt}`,
          targetPath: `/post/${post.id}`,
        });
      } catch (err) {
        this.logger.warn(
          `Không thể gửi thông báo cảm xúc bình luận: ${(err as Error).message}`,
        );
      }
    }

    const summary = await this.getCommentReactionsSummary(
      [comment.id],
      currentUser.id,
    );
    return {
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
      reactionCount: summary.totalByComment.get(comment.id) ?? 0,
      reactionBreakdown:
        summary.breakdownByComment.get(comment.id) ??
        createEmptyReactionBreakdown(),
      userReaction: summary.userReactionByComment.get(comment.id) ?? null,
      createdAt: comment.createdAt.toISOString(),
    };
  }

  async getCommentReactions(
    currentUser: AuthenticatedUser | undefined,
    postId: string,
    commentId: string,
    query: PostReactionsQueryDto,
  ): Promise<PaginatedPostReactions> {
    const post = await this.assertCanViewPost(currentUser, postId);
    if (!isUUID(commentId, '4')) {
      throw new NotFoundException('Không tìm thấy bình luận');
    }

    const comment = await this.postCommentRepository.findOne({
      where: { id: commentId, postId: post.id },
    });
    if (!comment) {
      throw new NotFoundException('Không tìm thấy bình luận');
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    if (!this.postCommentReactionRepository) {
      return {
        items: [],
        meta: new PaginationMetaDto(page, limit, 0),
      };
    }

    const isAdmin = isAdminRole(currentUser?.role);
    const blockedUserIds =
      currentUser && !isAdmin && this.userBlocksService
        ? await this.userBlocksService.getAllBlockedRelationUserIds(
            currentUser.id,
          )
        : [];

    const [rows, totalItems] =
      await this.postCommentReactionRepository.findAndCount({
        where: {
          commentId: comment.id,
          ...(query.reactionType ? { type: query.reactionType } : {}),
          ...(blockedUserIds.length > 0
            ? { userId: Not(In(blockedUserIds)) }
            : {}),
        },
        relations: { user: true },
        order: { createdAt: 'DESC' },
        skip: (page - 1) * limit,
        take: limit,
      });

    const items: PostReactionUserResponse[] = rows.map((row) => ({
      id: row.id,
      user: {
        id: row.user?.id ?? row.userId,
        fullName: row.user?.fullName ?? 'Người dùng Lyora',
        ...(isAdmin || (currentUser && row.userId === currentUser.id)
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

  async sharePost(
    currentUser: AuthenticatedUser,
    postId: string,
    dto?: SharePostDto,
  ): Promise<PostResponse> {
    const post = await this.assertCanViewPost(currentUser, postId);
    if (post.moderationStatus === PostModerationStatus.HIDDEN) {
      throw new BadRequestException('Không thể chia sẻ bài viết đang bị ẩn');
    }
    if (post.groupApprovalStatus === GroupPostApprovalStatus.PENDING) {
      throw new BadRequestException(
        'Bài viết đang chờ quản trị viên nhóm duyệt, chưa thể chia sẻ',
      );
    }
    if (post.groupApprovalStatus === GroupPostApprovalStatus.REJECTED) {
      throw new BadRequestException(
        'Không thể chia sẻ bài viết đã bị từ chối trong nhóm',
      );
    }

    const mode = dto?.mode ?? PostShareMode.LINK;

    if (mode === PostShareMode.FEED) {
      let targetPost = post;
      if (post.sharedPostId) {
        try {
          targetPost = await this.assertCanViewPost(
            currentUser,
            post.sharedPostId,
          );
        } catch (err) {
          if (err instanceof NotFoundException) {
            throw new BadRequestException(
              'Bài viết gốc hiện không khả dụng để chia sẻ lại',
            );
          }
          throw err;
        }
        if (targetPost.moderationStatus === PostModerationStatus.HIDDEN) {
          throw new BadRequestException(
            'Bài viết gốc hiện không khả dụng để chia sẻ lại',
          );
        }
      }

      if (targetPost.groupId && this.groupRepository) {
        const targetGroup = await this.groupRepository.findOne({
          where: { id: targetPost.groupId },
        });
        if (targetGroup && targetGroup.privacy === GroupPrivacy.PRIVATE) {
          throw new BadRequestException(
            'Không thể chia sẻ bài viết từ nhóm riêng tư lên bảng tin cá nhân',
          );
        }
      } else if (targetPost.visibility === PostVisibility.PRIVATE) {
        throw new BadRequestException(
          'Không thể chia sẻ bài viết ở chế độ Chỉ mình tôi lên bảng tin',
        );
      }

      const repostContent = dto?.content?.trim() ?? '';
      if (repostContent.length > 0 && this.hashtagsService) {
        await this.hashtagsService.assertNoBlockedHashtags(repostContent);
      }
      const repostVisibility = isAdminRole(currentUser.role)
        ? PostVisibility.PUBLIC
        : (dto?.visibility ?? PostVisibility.PUBLIC);

      let moderationLogId: string | undefined;
      if (repostContent.length > 0) {
        moderationLogId = await this.enforceAiPostModeration({
          currentUser,
          actionType: PostModerationReviewActionType.SHARE,
          targetPostId: targetPost.id,
          targetPostContext: targetPost.content,
          content: repostContent,
          visibility: repostVisibility,
          media: [],
          taggedUserIds: [],
        });
      }

      const createdRepost = await this.runInTransaction(async (manager) => {
        const postRepo = manager
          ? manager.getRepository(Post)
          : this.postRepository;
        const shareRepo = manager
          ? manager.getRepository(PostShare)
          : this.postShareRepository;

        const savedRepost = await postRepo.save(
          postRepo.create({
            authorId: currentUser.id,
            content: repostContent,
            visibility: repostVisibility,
            media: [],
            sharedPostId: targetPost.id,
            ...this.resolveRepostTopicFields(repostContent, targetPost),
          }),
        );

        if (this.hashtagsService && repostContent.length > 0) {
          await this.hashtagsService.syncPostHashtags(
            manager ?? null,
            savedRepost.id,
            repostContent,
          );
        }

        if (shareRepo) {
          await shareRepo.save(
            shareRepo.create({
              postId: targetPost.id,
              userId: currentUser.id,
              shareMode: PostShareMode.FEED,
              sharedPostCopyId: savedRepost.id,
            }),
          );
          const sharesCount = await shareRepo.count({
            where: { postId: targetPost.id },
          });
          await postRepo.update(targetPost.id, { sharesCount });
        } else {
          await postRepo.update(targetPost.id, {
            sharesCount: targetPost.sharesCount + 1,
          });
        }

        return savedRepost;
      });
      this.postAiModerationService?.linkUsageLog?.(moderationLogId, {
        type: 'POST',
        id: createdRepost.id,
      });
      await this.invalidateFeedSnapshot(currentUser.id);

      if (this.notificationsService && targetPost.authorId !== currentUser.id) {
        const actor = await this.userRepository.findOne({
          select: { id: true, fullName: true },
          where: { id: currentUser.id },
        });
        const actorName = actor?.fullName?.trim() || 'Người dùng Lyora';
        const excerpt = repostContent
          ? summarizeAppealPostExcerpt(repostContent)
          : summarizeAppealPostExcerpt(targetPost.content);

        await this.notificationsService.createPostInteractionNotice({
          recipientId: targetPost.authorId,
          actorId: currentUser.id,
          type: NotificationType.POST_SHARED,
          title: `${actorName} đã chia sẻ bài viết của bạn lên bảng tin`,
          description: `Nội dung: ${excerpt}`,
          targetPath: `/post/${createdRepost.id}`,
        });
      }

      const refreshedTarget = await this.getPostOrThrow(targetPost.id);
      const [response] = await this.toResponses([refreshedTarget], currentUser);
      return response;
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
            shareMode: PostShareMode.LINK,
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

    const refreshed = await this.getPostOrThrow(post.id);
    const [response] = await this.toResponses([refreshed], currentUser);
    return response;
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
    currentUser: AuthenticatedUser | undefined,
    postId: string,
    query: PostReactionsQueryDto,
  ): Promise<PaginatedPostReactions> {
    const post = await this.assertCanViewPost(currentUser, postId);
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    const isAdmin = isAdminRole(currentUser?.role);
    const blockedUserIds =
      currentUser && !isAdmin && this.userBlocksService
        ? await this.userBlocksService.getAllBlockedRelationUserIds(
            currentUser.id,
          )
        : [];

    const [rows, totalItems] = await this.postReactionRepository.findAndCount({
      where: {
        postId: post.id,
        ...(query.reactionType ? { type: query.reactionType } : {}),
        ...(blockedUserIds.length > 0
          ? { userId: Not(In(blockedUserIds)) }
          : {}),
      },
      relations: { user: true },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    const items: PostReactionUserResponse[] = rows.map((row) => ({
      id: row.id,
      user: {
        id: row.user?.id ?? row.userId,
        fullName: row.user?.fullName ?? 'Người dùng Lyora',
        ...(isAdmin || (currentUser && row.userId === currentUser.id)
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
    currentUser: AuthenticatedUser | undefined,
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

    const isAdmin = isAdminRole(currentUser?.role);
    const blockedUserIds =
      currentUser && !isAdmin && this.userBlocksService
        ? await this.userBlocksService.getAllBlockedRelationUserIds(
            currentUser.id,
          )
        : [];

    const [rows, totalItems] = await this.postShareRepository.findAndCount({
      where: {
        postId: post.id,
        ...(blockedUserIds.length > 0
          ? { userId: Not(In(blockedUserIds)) }
          : {}),
      },
      relations: { user: true },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    const items: PostShareUserResponse[] = rows.map((row) => ({
      id: row.id,
      user: {
        id: row.user?.id ?? row.userId,
        fullName: row.user?.fullName ?? 'Người dùng Lyora',
        ...(isAdmin || (currentUser && row.userId === currentUser.id)
          ? { email: row.user?.email }
          : {}),
        avatarUrl: row.user?.avatarUrl ?? null,
      },
      shareMode: row.shareMode ?? PostShareMode.LINK,
      createdAt: row.createdAt.toISOString(),
    }));

    return {
      items,
      meta: new PaginationMetaDto(page, limit, totalItems),
    };
  }

  private async assertCanViewPost(
    currentUser: AuthenticatedUser | undefined,
    id: string,
  ): Promise<Post> {
    const post = await this.getPostOrThrow(id);
    const isHidden = post.moderationStatus === PostModerationStatus.HIDDEN;

    if (!currentUser) {
      if (isHidden) {
        throw new NotFoundException(
          'Bài viết không tồn tại hoặc bạn không có quyền xem',
        );
      }
      if (post.groupId) {
        if (!this.groupRepository) {
          throw new NotFoundException(
            'Bài viết không tồn tại hoặc bạn không có quyền xem',
          );
        }
        const group = await this.groupRepository.findOne({
          where: { id: post.groupId },
        });
        if (
          !group ||
          group.privacy !== GroupPrivacy.PUBLIC ||
          group.isLocked ||
          post.groupApprovalStatus !== GroupPostApprovalStatus.APPROVED
        ) {
          throw new NotFoundException(
            'Bài viết không tồn tại hoặc bạn không có quyền xem',
          );
        }
        return post;
      }
      if (post.visibility !== PostVisibility.PUBLIC) {
        throw new NotFoundException(
          'Bài viết không tồn tại hoặc bạn không có quyền xem',
        );
      }
      return post;
    }

    const isAdmin = isAdminRole(currentUser.role);
    if (isHidden && post.authorId !== currentUser.id && !isAdmin) {
      throw new NotFoundException('Bài viết không tồn tại hoặc đã bị xóa');
    }

    if (
      !isAdmin &&
      post.authorId !== currentUser.id &&
      this.userBlocksService &&
      (await this.userBlocksService.isAnyBlockedBetween(
        currentUser.id,
        post.authorId,
      ))
    ) {
      throw new NotFoundException('Bài viết không tồn tại hoặc đã bị xóa');
    }

    if (post.groupId) {
      if (!this.groupRepository || !this.groupMemberRepository) {
        throw new NotFoundException('Bài viết không tồn tại hoặc đã bị xóa');
      }
      const group = await this.groupRepository.findOne({
        where: { id: post.groupId },
      });
      if (!group) {
        throw new NotFoundException('Bài viết không tồn tại hoặc đã bị xóa');
      }

      if (post.groupApprovalStatus === GroupPostApprovalStatus.REJECTED) {
        if (post.authorId !== currentUser.id) {
          throw new NotFoundException('Bài viết không tồn tại hoặc đã bị xóa');
        }
        return post;
      }

      if (isAdmin) {
        return post;
      }

      const membership = await this.groupMemberRepository.findOne({
        where: {
          groupId: group.id,
          userId: currentUser.id,
          status: GroupMemberStatus.APPROVED,
        },
      });
      const isGroupAdmin =
        membership?.role === GroupMemberRole.OWNER ||
        membership?.role === GroupMemberRole.ADMIN;

      if (group.privacy === GroupPrivacy.PRIVATE && !membership) {
        throw new NotFoundException('Bài viết không tồn tại hoặc đã bị xóa');
      }

      if (
        post.groupApprovalStatus === GroupPostApprovalStatus.PENDING &&
        post.authorId !== currentUser.id &&
        !isGroupAdmin
      ) {
        throw new NotFoundException('Bài viết không tồn tại hoặc đã bị xóa');
      }

      return post;
    }

    const isFriendVisible =
      post.visibility === PostVisibility.FRIENDS &&
      (await this.isAcceptedFriend(currentUser.id, post.authorId));

    const canView =
      post.visibility === PostVisibility.PUBLIC ||
      post.authorId === currentUser.id ||
      isAdmin ||
      isFriendVisible;

    if (!canView) {
      throw new NotFoundException('Bài viết không tồn tại hoặc đã bị xóa');
    }
    return post;
  }

  async hardDeletePost(
    post: Pick<Post, 'id' | 'authorId' | 'groupId' | 'groupApprovalStatus'>,
  ): Promise<void> {
    if (this.dataSource && typeof this.dataSource.transaction === 'function') {
      await this.dataSource.transaction(async (manager) => {
        await hardDeletePostInTransaction(manager, post);
      });
    } else {
      await this.postRepository.delete({ id: post.id });
      if (
        post.groupId &&
        post.groupApprovalStatus === GroupPostApprovalStatus.APPROVED &&
        this.groupRepository
      ) {
        await this.groupRepository
          .createQueryBuilder()
          .update(Group)
          .set({ postsCount: () => 'GREATEST("postsCount" - 1, 0)' })
          .where('id = :groupId', { groupId: post.groupId })
          .execute();
      }
    }

    if (this.hashtagsService) {
      await this.hashtagsService.invalidateTrendingCache();
    }
    await this.invalidateFeedSnapshot(post.authorId);
  }

  async removeComment(
    currentUser: AuthenticatedUser,
    postId: string,
    commentId: string,
  ): Promise<{
    deletedCommentId: string;
    deletedCount: number;
    commentsCount: number;
  }> {
    const post = await this.getPostOrThrow(postId);
    const comment = await this.postCommentRepository.findOne({
      where: { id: commentId, postId: post.id },
    });
    if (!comment) {
      throw new NotFoundException('Không tìm thấy bình luận');
    }

    const isAdmin = isAdminRole(currentUser.role);
    const isCommentAuthor = comment.authorId === currentUser.id;
    const isPostAuthor = post.authorId === currentUser.id;

    let isGroupAdmin = false;
    if (
      post.groupId &&
      !isCommentAuthor &&
      !isPostAuthor &&
      !isAdmin &&
      this.groupMemberRepository
    ) {
      const membership = await this.groupMemberRepository.findOne({
        where: {
          groupId: post.groupId,
          userId: currentUser.id,
          status: GroupMemberStatus.APPROVED,
        },
      });
      isGroupAdmin =
        membership?.role === GroupMemberRole.OWNER ||
        membership?.role === GroupMemberRole.ADMIN;
    }

    if (!isCommentAuthor && !isPostAuthor && !isAdmin && !isGroupAdmin) {
      throw new ForbiddenException('Bạn không có quyền xóa bình luận này');
    }

    const runDelete = async (manager: EntityManager): Promise<number> => {
      const commentRepo = manager.getRepository(PostComment);
      const childComments = await commentRepo.find({
        where: { postId: post.id, parentId: comment.id },
        select: { id: true },
      });
      const targetIds = [comment.id, ...childComments.map((item) => item.id)];

      await manager.delete(CommentMention, { commentId: In(targetIds) });
      await manager.delete(PostCommentReaction, { commentId: In(targetIds) });
      await manager.delete(PostComment, { id: In(targetIds) });

      await manager
        .createQueryBuilder()
        .update(Post)
        .set({
          commentsCount: () =>
            `GREATEST("commentsCount" - ${targetIds.length}, 0)`,
        })
        .where('id = :postId', { postId: post.id })
        .execute();

      return targetIds.length;
    };

    const deletedCount = this.dataSource
      ? await this.dataSource.transaction(runDelete)
      : await runDelete(this.postRepository.manager);

    const updatedPost = await this.postRepository.findOne({
      where: { id: post.id },
      select: { id: true, commentsCount: true },
    });

    return {
      deletedCommentId: comment.id,
      deletedCount,
      commentsCount:
        updatedPost?.commentsCount ??
        Math.max(0, (post.commentsCount ?? 0) - deletedCount),
    };
  }

  async remove(currentUser: AuthenticatedUser, id: string): Promise<void> {
    const post = await this.getPostOrThrow(id);
    const isAdmin = isAdminRole(currentUser.role);

    let canRemoveAsGroupAdmin = false;
    if (
      post.groupId &&
      post.authorId !== currentUser.id &&
      !isAdmin &&
      this.groupMemberRepository
    ) {
      const membership = await this.groupMemberRepository.findOne({
        where: {
          groupId: post.groupId,
          userId: currentUser.id,
          status: GroupMemberStatus.APPROVED,
        },
      });
      canRemoveAsGroupAdmin =
        membership?.role === GroupMemberRole.OWNER ||
        membership?.role === GroupMemberRole.ADMIN;
    }

    if (
      post.authorId !== currentUser.id &&
      !isAdmin &&
      !canRemoveAsGroupAdmin
    ) {
      throw new ForbiddenException('Bạn không có quyền xóa bài viết này');
    }

    await this.hardDeletePost(post);
    if (currentUser.id !== post.authorId) {
      await this.invalidateFeedSnapshot(currentUser.id);
    }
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

  async submitModerationReview(
    currentUser: AuthenticatedUser,
    dto: SubmitPostModerationReviewDto,
  ): Promise<SubmitPostModerationReviewResponse> {
    if (!this.postAiModerationService || !this.postModerationReviewRepository) {
      throw new NotImplementedException(
        'Hệ thống tiếp nhận kiểm duyệt AI hiện chưa sẵn sàng',
      );
    }

    const snapshot =
      await this.postAiModerationService.consumeBlockedSubmissionSnapshot(
        dto.reviewToken,
        currentUser.id,
      );

    const trimmedAuthorNote = dto.authorNote?.trim() || null;

    if (
      snapshot.reviewId &&
      typeof this.postModerationReviewRepository.findOne === 'function'
    ) {
      const existing = await this.postModerationReviewRepository.findOne({
        where: { id: snapshot.reviewId, authorId: currentUser.id },
      });

      if (existing) {
        if (existing.status !== PostModerationReviewStatus.PENDING) {
          throw new BadRequestException(
            'Yêu cầu kiểm duyệt này đã được quản trị viên xử lý trước đó.',
          );
        }

        if (trimmedAuthorNote) {
          existing.authorNote = trimmedAuthorNote;
          const updated =
            await this.postModerationReviewRepository.save(existing);
          return {
            id: updated.id,
            status: updated.status,
            actionType: updated.actionType,
            createdAt: updated.createdAt.toISOString(),
          };
        }

        return {
          id: existing.id,
          status: existing.status,
          actionType: existing.actionType,
          createdAt: existing.createdAt.toISOString(),
        };
      }
    }

    const saved = await this.postModerationReviewRepository.save(
      this.postModerationReviewRepository.create({
        actionType: snapshot.actionType,
        targetPostId: snapshot.targetPostId,
        publishedPostId: null,
        authorId: currentUser.id,
        content: snapshot.content,
        visibility: snapshot.visibility,
        media: snapshot.media,
        taggedUserIds: snapshot.taggedUserIds,
        mentions: snapshot.mentions ?? null,
        authorNote: trimmedAuthorNote,
        aiSeverity: snapshot.aiSeverity,
        aiCategories: snapshot.aiCategories,
        aiSummary: snapshot.aiSummary,
        aiExplanation: snapshot.aiExplanation,
        aiModel: snapshot.aiModel,
        isTechnicalFallback: snapshot.isTechnicalFallback,
        status: PostModerationReviewStatus.PENDING,
      }),
    );
    this.postAiModerationService.linkUsageLog?.(snapshot.usageLogId, {
      type: 'POST_REVIEW',
      id: saved.id,
    });

    await this.notifyAdminsAboutAiModerationReview({
      currentUser,
      actionType: snapshot.actionType,
      content: snapshot.content,
      isAutoBlocked: false,
    });

    return {
      id: saved.id,
      status: saved.status,
      actionType: saved.actionType,
      createdAt: saved.createdAt.toISOString(),
    };
  }

  private async notifyAdminsAboutAiModerationReview(params: {
    currentUser: AuthenticatedUser;
    actionType: PostModerationReviewActionType;
    content: string;
    isAutoBlocked: boolean;
  }): Promise<void> {
    if (!this.notificationsService) {
      return;
    }

    try {
      const [author, admins] = await Promise.all([
        this.userRepository.findOne({
          select: { id: true, fullName: true },
          where: { id: params.currentUser.id },
        }),
        this.userRepository.find({
          select: { id: true },
          where: { role: In([...ADMIN_ROLES]), isActive: true },
        }),
      ]);
      const authorName =
        author?.fullName?.trim() ||
        params.currentUser.email ||
        'Người dùng Lyora';
      const excerpt = summarizeAppealPostExcerpt(params.content);
      const actionLabel =
        params.actionType === PostModerationReviewActionType.UPDATE
          ? 'chỉnh sửa bài viết'
          : params.actionType === PostModerationReviewActionType.SHARE
            ? 'chia sẻ bài viết'
            : 'đăng bài viết mới';

      const title = params.isAutoBlocked
        ? 'AI đã chặn một bài viết vi phạm'
        : 'Có bài viết bị AI chặn cần kiểm duyệt thủ công';
      const description = params.isAutoBlocked
        ? `Hệ thống AI đã chặn thao tác ${actionLabel} của ${authorName}: ${excerpt}.`
        : `${authorName} đã gửi yêu cầu duyệt (${actionLabel}): ${excerpt}.`;

      await Promise.all(
        admins.map((admin) =>
          this.notificationsService!.createModerationNotice({
            recipientId: admin.id,
            actorId: params.currentUser.id,
            type: NotificationType.POST_AI_REVIEW_SUBMITTED,
            title,
            description,
            targetPath: '/admin/posts?tab=ai-reviews',
          }),
        ),
      );
    } catch (err) {
      this.logger.warn(
        `Không thể gửi thông báo kiểm duyệt AI cho quản trị viên: ${(err as Error).message}`,
      );
    }
  }

  private async enforceAiPostModeration(params: {
    currentUser: AuthenticatedUser;
    actionType: PostModerationReviewActionType;
    targetPostId: string | null;
    targetPostContext?: string | null;
    content: string;
    visibility: PostVisibility;
    media: PostMediaItem[];
    taggedUserIds: string[];
    mentions?: MentionInputItem[];
  }): Promise<string | undefined> {
    if (!this.postAiModerationService) {
      return undefined;
    }

    const evaluation = await this.postAiModerationService.evaluateSubmission({
      actionType: params.actionType,
      targetPostId: params.targetPostId,
      targetPostContext: params.targetPostContext,
      content: params.content,
      media: params.media,
      authorId: params.currentUser.id,
      actorRole: params.currentUser.role,
    });

    if (evaluation.allowed) {
      return evaluation.usageLogId;
    }

    let autoReviewId: string | null = null;
    if (
      this.postModerationReviewRepository &&
      params.currentUser.role === UserRole.CLIENT &&
      !evaluation.isTechnicalFallback
    ) {
      try {
        const savedReview = await this.postModerationReviewRepository.save(
          this.postModerationReviewRepository.create({
            actionType: params.actionType,
            targetPostId: params.targetPostId,
            publishedPostId: null,
            authorId: params.currentUser.id,
            content: params.content,
            visibility: params.visibility,
            media: params.media,
            taggedUserIds:
              params.taggedUserIds.length > 0 ? params.taggedUserIds : null,
            mentions:
              params.mentions && params.mentions.length > 0
                ? params.mentions
                : null,
            authorNote: null,
            aiSeverity: evaluation.severity,
            aiCategories: evaluation.categories,
            aiSummary: evaluation.summary,
            aiExplanation: evaluation.explanation,
            aiModel: evaluation.aiModel,
            isTechnicalFallback: false,
            status: PostModerationReviewStatus.PENDING,
          }),
        );
        autoReviewId = savedReview.id ?? null;
        if (autoReviewId) {
          this.postAiModerationService.linkUsageLog?.(evaluation.usageLogId, {
            type: 'POST_REVIEW',
            id: autoReviewId,
          });
        }

        await this.notifyAdminsAboutAiModerationReview({
          currentUser: params.currentUser,
          actionType: params.actionType,
          content: params.content,
          isAutoBlocked: true,
        });
      } catch (err) {
        this.logger.warn(
          `Không thể tự động lưu báo cáo kiểm duyệt AI: ${(err as Error).message}`,
        );
      }
    }

    const { reviewToken, expiresInSeconds } =
      await this.postAiModerationService.saveBlockedSubmissionSnapshot({
        usageLogId: evaluation.usageLogId,
        reviewId: autoReviewId,
        authorId: params.currentUser.id,
        actionType: params.actionType,
        targetPostId: params.targetPostId,
        content: params.content,
        visibility: params.visibility,
        media: params.media,
        taggedUserIds:
          params.taggedUserIds.length > 0 ? params.taggedUserIds : null,
        mentions:
          params.mentions && params.mentions.length > 0
            ? params.mentions
            : null,
        aiSeverity: evaluation.severity,
        aiCategories: evaluation.categories,
        aiSummary: evaluation.summary,
        aiExplanation: evaluation.explanation,
        aiModel: evaluation.aiModel,
        isTechnicalFallback: evaluation.isTechnicalFallback,
      });

    const details: PostAiModerationBlockDetails = {
      ...(autoReviewId ? { reviewId: autoReviewId } : {}),
      reviewToken,
      expiresInSeconds,
      actionType: params.actionType,
      targetPostId: params.targetPostId,
      severity: evaluation.severity,
      categories: evaluation.categories,
      summary: evaluation.summary,
      explanation: evaluation.explanation,
      isTechnicalFallback: evaluation.isTechnicalFallback,
    };

    const message = evaluation.isTechnicalFallback
      ? 'Hệ thống kiểm duyệt AI đang tạm bận, vui lòng thử lại sau hoặc gửi bài viết cho quản trị viên kiểm duyệt thủ công.'
      : 'Bài viết chưa thể đăng do phát hiện dấu hiệu vi phạm tiêu chuẩn cộng đồng.';

    throw new UnprocessableEntityException({
      message,
      code: 'POST_AI_MODERATION_BLOCKED',
      details,
    });
  }

  /**
   * Bài chia sẻ lại có nội dung riêng đủ dài thì cho AI gắn chủ đề; còn không thì
   * thừa hưởng chủ đề của bài gốc.
   */
  private resolveRepostTopicFields(
    repostContent: string,
    targetPost: Post,
  ): Partial<Post> {
    const fields = resolveTopicFields(repostContent);
    if (fields?.topicsStatus === PostTopicsStatus.PENDING) {
      return fields;
    }
    const inherited = targetPost.topics ?? [];
    return {
      contentHash: fields?.contentHash ?? null,
      topics: inherited,
      topicsStatus:
        inherited.length > 0 ? PostTopicsStatus.DONE : PostTopicsStatus.SKIPPED,
    };
  }

  async hidePostFromFeed(
    currentUser: AuthenticatedUser,
    postId: string,
  ): Promise<{ hidden: boolean }> {
    const post = await this.assertCanViewPost(currentUser, postId);
    if (post.authorId === currentUser.id) {
      throw new BadRequestException('Không thể ẩn bài viết của chính mình');
    }
    if (!this.feedRankingService) {
      throw new NotImplementedException('Tính năng ẩn bài viết chưa sẵn sàng');
    }
    await this.feedRankingService.hidePost(currentUser.id, post.id);
    return { hidden: true };
  }

  /** Lưu / bỏ lưu bài viết (bấm lần nữa để bỏ lưu). Trả về bài viết sau khi cập nhật. */
  async toggleBookmark(
    currentUser: AuthenticatedUser,
    postId: string,
  ): Promise<PostResponse> {
    if (!this.postBookmarkRepository) {
      throw new NotImplementedException(
        'Tính năng lưu bài viết hiện chưa sẵn sàng',
      );
    }
    const post = await this.assertCanViewPost(currentUser, postId);
    const existing = await this.postBookmarkRepository.findOne({
      where: { userId: currentUser.id, postId: post.id },
    });

    if (existing) {
      await this.postBookmarkRepository.delete({
        userId: currentUser.id,
        postId: post.id,
      });
    } else {
      try {
        await this.postBookmarkRepository.insert({
          userId: currentUser.id,
          postId: post.id,
        });
      } catch (error) {
        // Bấm 2 lần liên tiếp: bản ghi đã có thì coi như đã lưu.
        if ((error as { code?: string }).code !== '23505') {
          throw error;
        }
      }
    }

    const [response] = await this.toResponses([post], currentUser);
    return response;
  }

  async unhidePostFromFeed(
    currentUser: AuthenticatedUser,
    postId: string,
  ): Promise<{ hidden: boolean }> {
    if (!isUUID(postId, '4')) {
      throw new NotFoundException('Không tìm thấy bài viết');
    }
    if (!this.feedRankingService) {
      throw new NotImplementedException('Tính năng ẩn bài viết chưa sẵn sàng');
    }
    await this.feedRankingService.unhidePost(currentUser.id, postId);
    return { hidden: false };
  }

  /** Để bài vừa đăng/chia sẻ hiện ngay trên bảng tin đề xuất của chính người đăng. */
  private async invalidateFeedSnapshot(userId: string): Promise<void> {
    if (!this.feedRankingService) return;
    try {
      await this.feedRankingService.invalidate(userId);
    } catch (error) {
      this.logger.warn(
        `Không xóa được snapshot bảng tin: ${(error as Error).message}`,
      );
    }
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
    currentUser?: AuthenticatedUser,
  ): Promise<PostResponse[]> {
    if (posts.length === 0) {
      return [];
    }

    const currentUserId = currentUser?.id ?? null;
    const isAdmin = isAdminRole(currentUser?.role);
    const postIds = posts.map((post) => post.id);
    const moderationPostIds = isAdmin
      ? postIds
      : currentUserId
        ? posts.filter((p) => p.authorId === currentUserId).map((p) => p.id)
        : [];
    const allTaggedUserIds = [
      ...new Set(posts.flatMap((post) => post.taggedUserIds ?? [])),
    ];
    const sharedPostIds = [
      ...new Set(
        posts
          .map((post) => post.sharedPostId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const postGroupIds = [
      ...new Set(
        posts
          .map((post) => post.groupId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const allPostIdsForSocialMeta = [
      ...new Set([...postIds, ...sharedPostIds]),
    ];

    const bookmarkMetaPromise = this.loadBookmarkMeta(postIds, currentUserId);
    const ownerWarningsPromise = this.loadOwnerWarnings(
      currentUserId
        ? posts.filter((p) => p.authorId === currentUserId).map((p) => p.id)
        : [],
      currentUserId,
    );

    const useAggregateReactionQuery =
      typeof this.postReactionRepository.createQueryBuilder === 'function';

    const [
      aggregatedReactions,
      userReactions,
      legacyReactions,
      rawComments,
      appeals,
      taggedUsers,
      loadedSharedPosts,
      hashtagsByPost,
      mentionsByPost,
      loadedGroups,
      loadedGroupMembers,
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
      useAggregateReactionQuery && currentUserId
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
      sharedPostIds.length > 0
        ? this.postRepository.find({
            where: { id: In(sharedPostIds) },
          })
        : Promise.resolve([]),
      this.hashtagsService
        ? this.hashtagsService.loadHashtagsByPostIds(allPostIdsForSocialMeta)
        : Promise.resolve(new Map<string, string[]>()),
      this.hashtagsService
        ? this.hashtagsService.loadMentionsByPostIds(allPostIdsForSocialMeta)
        : Promise.resolve(new Map<string, MentionResponseItem[]>()),
      this.groupRepository && postGroupIds.length > 0
        ? this.groupRepository.find({
            select: { id: true, name: true, avatarUrl: true, privacy: true },
            where: { id: In(postGroupIds) },
          })
        : Promise.resolve([]),
      this.groupMemberRepository && postGroupIds.length > 0
        ? this.groupMemberRepository.find({
            select: { groupId: true, userId: true, role: true },
            where: {
              groupId: In(postGroupIds),
              userId: In([...new Set(posts.map((p) => p.authorId))]),
              status: GroupMemberStatus.APPROVED,
            },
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
    const authorGroupRoleMap = new Map<string, GroupMemberRole>(
      loadedGroupMembers.map((member) => [
        `${member.groupId}:${member.userId}`,
        member.role,
      ]),
    );

    const needFriendLookup =
      Boolean(currentUserId) &&
      !isAdmin &&
      loadedSharedPosts.some(
        (orig) =>
          orig.visibility === PostVisibility.FRIENDS &&
          orig.authorId !== currentUserId,
      );

    const [acceptedFriendIdSet, blockedAuthorIdSet] = await Promise.all([
      needFriendLookup && currentUserId
        ? this.getAcceptedFriendIds(currentUserId).then((ids) => new Set(ids))
        : Promise.resolve(new Set<string>()),
      currentUserId &&
      !isAdmin &&
      (loadedSharedPosts.length > 0 || rawComments.length > 0) &&
      this.userBlocksService
        ? this.userBlocksService
            .getAllBlockedRelationUserIds(currentUserId)
            .then((ids) => new Set(ids))
        : Promise.resolve(new Set<string>()),
    ]);

    const comments = [...rawComments]
      .reverse()
      .filter(
        (comment) =>
          isAdmin ||
          comment.authorId === currentUserId ||
          !blockedAuthorIdSet.has(comment.authorId),
      );

    const sharedPostMap = new Map<string, SharedPostPreviewResponse>();
    for (const orig of loadedSharedPosts) {
      const isBlockedOrig =
        !isAdmin &&
        orig.authorId !== currentUserId &&
        blockedAuthorIdSet.has(orig.authorId);
      const isHiddenOrig =
        (orig.moderationStatus ?? PostModerationStatus.ACTIVE) ===
        PostModerationStatus.HIDDEN;
      const canSeeHiddenOrig =
        !isHiddenOrig || orig.authorId === currentUserId || isAdmin;
      const canSeeVisibilityOrig =
        orig.visibility === PostVisibility.PUBLIC ||
        orig.authorId === currentUserId ||
        isAdmin ||
        (orig.visibility === PostVisibility.FRIENDS &&
          acceptedFriendIdSet.has(orig.authorId));

      const isPendingOrRejectedOrig =
        orig.groupApprovalStatus === GroupPostApprovalStatus.PENDING ||
        orig.groupApprovalStatus === GroupPostApprovalStatus.REJECTED;
      if (
        isBlockedOrig ||
        !canSeeHiddenOrig ||
        !canSeeVisibilityOrig ||
        isPendingOrRejectedOrig
      ) {
        sharedPostMap.set(orig.id, {
          id: orig.id,
          isUnavailable: true,
        });
        continue;
      }

      sharedPostMap.set(orig.id, {
        id: orig.id,
        isUnavailable: false,
        author: {
          id: orig.author?.id ?? orig.authorId,
          fullName: orig.author?.fullName ?? 'Người dùng Lyora',
          ...(orig.authorId === currentUserId || isAdmin
            ? { email: orig.author?.email }
            : {}),
          avatarUrl: orig.author?.avatarUrl ?? null,
          avatarViolation: buildAvatarViolation(orig.author),
        },
        content: orig.content,
        hashtags: hashtagsByPost.get(orig.id) ?? [],
        mentions: mentionsByPost.get(orig.id) ?? [],
        visibility: orig.visibility,
        media: orig.media ?? [],
        ...(isAdmin
          ? {
              moderationStatus:
                orig.moderationStatus ?? PostModerationStatus.ACTIVE,
            }
          : {}),
        createdAt: orig.createdAt.toISOString(),
      });
    }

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

    const [commentReactionsSummary, commentMentionsMap] = await Promise.all([
      this.getCommentReactionsSummary(
        comments.map((comment) => comment.id),
        currentUserId ?? undefined,
      ),
      this.hashtagsService && comments.length > 0
        ? this.hashtagsService.loadMentionsByCommentIds(
            comments.map((comment) => comment.id),
          )
        : Promise.resolve(new Map<string, MentionResponseItem[]>()),
    ]);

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
        mentions: commentMentionsMap.get(comment.id) ?? [],
        media: comment.media ?? null,
        reactionCount:
          commentReactionsSummary.totalByComment.get(comment.id) ??
          comment.reactionsCount ??
          0,
        reactionBreakdown:
          commentReactionsSummary.breakdownByComment.get(comment.id) ??
          createEmptyReactionBreakdown(),
        userReaction:
          commentReactionsSummary.userReactionByComment.get(comment.id) ?? null,
        createdAt: comment.createdAt.toISOString(),
      });
      if (list.length > MAX_PREVIEW_COMMENTS_PER_POST) {
        list.shift();
      }
      commentsByPost.set(comment.postId, list);
    }

    const bookmarkMeta = await bookmarkMetaPromise;
    const ownerWarnings = await ownerWarningsPromise;

    return posts.map((post) => {
      const postComments = commentsByPost.get(post.id) ?? [];
      const breakdown =
        breakdownByPost.get(post.id) ?? createEmptyReactionBreakdown();
      const reactionCount =
        totalReactionsByPost.get(post.id) ?? post.reactionsCount;
      const commentCount = Math.max(postComments.length, post.commentsCount);

      const canViewModeration = isAdmin || post.authorId === currentUserId;
      const resolvedSharedPost = resolveSharedPostPreview(post, sharedPostMap);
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
        hashtags: hashtagsByPost.get(post.id) ?? [],
        mentions: mentionsByPost.get(post.id) ?? [],
        group: post.groupId
          ? (groupSummaryMap.get(post.groupId) ?? null)
          : null,
        groupApprovalStatus: post.groupApprovalStatus ?? null,
        groupRejectionReason:
          post.groupApprovalStatus === GroupPostApprovalStatus.REJECTED &&
          post.authorId === currentUserId
            ? (post.groupRejectionReason ?? null)
            : null,
        groupReviewedAt:
          post.groupApprovalStatus === GroupPostApprovalStatus.REJECTED &&
          post.authorId === currentUserId &&
          post.groupReviewedAt
            ? post.groupReviewedAt.toISOString()
            : null,
        groupPinnedAt: post.groupPinnedAt
          ? post.groupPinnedAt.toISOString()
          : null,
        authorGroupRole: post.groupId
          ? (authorGroupRoleMap.get(`${post.groupId}:${post.authorId}`) ?? null)
          : null,
        sharedPostId: post.sharedPostId ?? null,
        sharedPost: resolvedSharedPost,
        isSharedPostUnavailable: Boolean(resolvedSharedPost?.isUnavailable),
        moderationStatus: post.moderationStatus ?? PostModerationStatus.ACTIVE,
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
        bookmarkCount: bookmarkMeta.counts.get(post.id) ?? 0,
        isBookmarked: bookmarkMeta.mine.has(post.id),
        ...(ownerWarnings.has(post.id)
          ? { ownerWarning: ownerWarnings.get(post.id) }
          : {}),
        createdAt: post.createdAt.toISOString(),
        updatedAt: post.updatedAt.toISOString(),
      };
    });
  }

  /** Cảnh cáo gần nhất của từng bài viết, chỉ nạp cho bài của chính người xem. */
  private async loadOwnerWarnings(
    ownPostIds: string[],
    viewerId: string | null,
  ): Promise<Map<string, PostOwnerWarningResponse>> {
    const result = new Map<string, PostOwnerWarningResponse>();
    if (
      !viewerId ||
      ownPostIds.length === 0 ||
      !this.violationWarningRepository ||
      typeof this.violationWarningRepository.find !== 'function'
    ) {
      return result;
    }
    const rows = await this.violationWarningRepository.find({
      where: { userId: viewerId, postId: In(ownPostIds) },
      order: { createdAt: 'DESC' },
    });
    for (const row of rows) {
      if (!row.postId || result.has(row.postId)) continue;
      result.set(row.postId, {
        id: row.id,
        action: row.action,
        reasons: row.reasons ?? [],
        note: row.note,
        isRead: Boolean(row.readAt),
        createdAt: row.createdAt.toISOString(),
      });
    }
    return result;
  }

  private async loadBookmarkMeta(
    postIds: string[],
    viewerId: string | null,
  ): Promise<{ counts: Map<string, number>; mine: Set<string> }> {
    const counts = new Map<string, number>();
    const mine = new Set<string>();
    if (
      !this.postBookmarkRepository ||
      postIds.length === 0 ||
      typeof this.postBookmarkRepository.createQueryBuilder !== 'function'
    ) {
      return { counts, mine };
    }

    const [countRows, viewerRows] = await Promise.all([
      this.postBookmarkRepository
        .createQueryBuilder('bookmark')
        .select('bookmark.postId', 'postId')
        .addSelect('COUNT(*)', 'count')
        .where('bookmark.postId IN (:...postIds)', { postIds })
        .groupBy('bookmark.postId')
        .getRawMany<{ postId: string; count: string }>(),
      viewerId
        ? this.postBookmarkRepository
            .createQueryBuilder('bookmark')
            .select('bookmark.postId', 'postId')
            .where('bookmark.postId IN (:...postIds)', { postIds })
            .andWhere('bookmark.userId = :viewerId', { viewerId })
            .getRawMany<{ postId: string }>()
        : Promise.resolve<{ postId: string }[]>([]),
    ]);

    for (const row of countRows) {
      counts.set(row.postId, Number(row.count) || 0);
    }
    for (const row of viewerRows) {
      mine.add(row.postId);
    }
    return { counts, mine };
  }

  private async getCommentReactionsSummary(
    commentIds: string[],
    currentUserId?: string,
    blockedUserIds: string[] = [],
  ): Promise<{
    breakdownByComment: Map<string, Record<PostReactionType, number>>;
    totalByComment: Map<string, number>;
    userReactionByComment: Map<string, PostReactionType>;
  }> {
    const breakdownByComment = new Map<
      string,
      Record<PostReactionType, number>
    >();
    const totalByComment = new Map<string, number>();
    const userReactionByComment = new Map<string, PostReactionType>();

    if (!this.postCommentReactionRepository || commentIds.length === 0) {
      return { breakdownByComment, totalByComment, userReactionByComment };
    }

    const summaryQb = this.postCommentReactionRepository
      .createQueryBuilder('cr')
      .select('cr.commentId', 'commentId')
      .addSelect('cr.type', 'type')
      .addSelect('COUNT(cr.id)', 'count')
      .where('cr.commentId IN (:...commentIds)', { commentIds });
    if (blockedUserIds.length > 0) {
      summaryQb.andWhere('cr.userId NOT IN (:...blockedUserIds)', {
        blockedUserIds,
      });
    }

    const [groupedRows, myReactions] = await Promise.all([
      summaryQb.groupBy('cr.commentId').addGroupBy('cr.type').getRawMany<{
        commentId: string;
        type: PostReactionType;
        count: string;
      }>(),
      currentUserId
        ? this.postCommentReactionRepository.find({
            select: { commentId: true, type: true },
            where: { commentId: In(commentIds), userId: currentUserId },
          })
        : Promise.resolve([]),
    ]);

    for (const row of groupedRows) {
      const count = parseInt(row.count, 10) || 0;
      const breakdown =
        breakdownByComment.get(row.commentId) ?? createEmptyReactionBreakdown();
      breakdown[row.type] = (breakdown[row.type] ?? 0) + count;
      breakdownByComment.set(row.commentId, breakdown);
      totalByComment.set(
        row.commentId,
        (totalByComment.get(row.commentId) ?? 0) + count,
      );
    }

    for (const item of myReactions) {
      userReactionByComment.set(item.commentId, item.type);
    }

    return { breakdownByComment, totalByComment, userReactionByComment };
  }

  async notifyFollowersAboutNewPost(params: {
    post: Post;
    group?: Group | null;
    actorId: string;
    actorName: string;
  }): Promise<void> {
    if (
      !this.followsService ||
      !this.notificationsService ||
      params.post.visibility === PostVisibility.PRIVATE
    ) {
      return;
    }

    const followerIds = await this.followsService.getFollowerIds(
      params.actorId,
    );
    if (followerIds.length === 0) return;

    let eligibleIds = await this.filterViewableMentionRecipients(
      params.actorId,
      params.post.visibility,
      followerIds.filter((id) => id !== params.actorId),
    );

    if (
      params.group &&
      params.group.privacy === GroupPrivacy.PRIVATE &&
      this.groupMemberRepository &&
      eligibleIds.length > 0
    ) {
      const members = await this.groupMemberRepository.find({
        where: {
          groupId: params.group.id,
          userId: In(eligibleIds),
          status: GroupMemberStatus.APPROVED,
        },
        select: { userId: true },
      });
      const memberSet = new Set(members.map((m) => m.userId));
      eligibleIds = eligibleIds.filter((id) => memberSet.has(id));
    }

    if (eligibleIds.length === 0) return;

    const snippet = params.post.content.trim().slice(0, 80);
    const description = snippet
      ? `${params.actorName} vừa đăng bài viết mới: "${snippet}"`
      : `${params.actorName} vừa đăng một bài viết mới.`;

    await Promise.all(
      eligibleIds.map((recipientId) =>
        this.notificationsService!.createNotice({
          recipientId,
          actorId: params.actorId,
          type: NotificationType.FOLLOWED_USER_POST,
          title: 'Bài viết mới từ người bạn theo dõi',
          description,
          targetPath: `/post/${params.post.id}`,
        }).catch(() => undefined),
      ),
    );
  }

  private async filterViewableMentionRecipients(
    postAuthorId: string,
    visibility: PostVisibility,
    candidateIds: string[],
  ): Promise<string[]> {
    if (candidateIds.length === 0 || visibility === PostVisibility.PRIVATE) {
      return [];
    }
    const blockedSet = this.userBlocksService
      ? new Set(
          await this.userBlocksService.getAllBlockedRelationUserIds(
            postAuthorId,
          ),
        )
      : new Set<string>();
    const nonBlockedCandidates = candidateIds.filter(
      (uid) => !blockedSet.has(uid),
    );
    if (nonBlockedCandidates.length === 0) {
      return [];
    }
    if (visibility === PostVisibility.PUBLIC) {
      return nonBlockedCandidates;
    }
    const friendIds = new Set(await this.getAcceptedFriendIds(postAuthorId));
    return nonBlockedCandidates.filter(
      (uid) => uid === postAuthorId || friendIds.has(uid),
    );
  }

  private async notifyPostMentions(params: {
    postId: string;
    postAuthorId: string;
    visibility: PostVisibility;
    content: string;
    actorId: string;
    actorName: string;
    mentionedUserIds: string[];
  }): Promise<void> {
    if (!this.notificationsService || params.mentionedUserIds.length === 0) {
      return;
    }

    const recipients = await this.filterViewableMentionRecipients(
      params.postAuthorId,
      params.visibility,
      params.mentionedUserIds,
    );
    if (recipients.length === 0) return;

    const excerpt = summarizeAppealPostExcerpt(params.content);
    try {
      await Promise.all(
        recipients.map((recipientId) =>
          this.notificationsService!.createPostInteractionNotice({
            recipientId,
            actorId: params.actorId,
            type: NotificationType.POST_MENTIONED,
            title: `${params.actorName} đã nhắc đến bạn trong một bài viết`,
            description: `Nội dung: ${excerpt}`,
            targetPath: `/post/${params.postId}`,
          }),
        ),
      );
    } catch (err) {
      this.logger.warn(
        `Không thể gửi thông báo nhắc đến trong bài viết: ${(err as Error).message}`,
      );
    }
  }

  private async assertCanBrowseGroupPosts(
    currentUser: AuthenticatedUser | undefined,
    groupId: string,
  ): Promise<void> {
    if (!this.groupRepository || !this.groupMemberRepository) {
      throw new NotImplementedException(
        'Tính năng hội nhóm hiện chưa sẵn sàng',
      );
    }
    const group = await this.groupRepository.findOne({
      where: { id: groupId },
    });
    if (!group) {
      throw new NotFoundException('Không tìm thấy hội nhóm');
    }
    if (!currentUser) {
      if (group.privacy === GroupPrivacy.PRIVATE) {
        throw new ForbiddenException(
          'Đây là nhóm riêng tư. Vui lòng tham gia nhóm để xem bài viết.',
        );
      }
      if (group.isLocked) {
        throw new ForbiddenException('Hội nhóm này hiện đang bị tạm khóa.');
      }
      return;
    }
    if (
      group.privacy === GroupPrivacy.PRIVATE &&
      !isAdminRole(currentUser.role)
    ) {
      const membership = await this.groupMemberRepository.findOne({
        where: {
          groupId: group.id,
          userId: currentUser.id,
          status: GroupMemberStatus.APPROVED,
        },
      });
      if (!membership) {
        throw new ForbiddenException(
          'Đây là nhóm riêng tư. Vui lòng tham gia nhóm để xem bài viết.',
        );
      }
    }
  }

  private async getApprovedGroupIds(userId: string): Promise<string[]> {
    if (!this.groupMemberRepository) {
      return [];
    }
    const rows = await this.groupMemberRepository.find({
      select: { groupId: true },
      where: { userId, status: GroupMemberStatus.APPROVED },
    });
    return rows.map((row) => row.groupId);
  }

  private async notifyGroupAdminsAboutPendingPost(params: {
    group: Group;
    postId: string;
    authorId: string;
    authorName: string;
    content: string;
  }): Promise<void> {
    if (!this.notificationsService || !this.groupMemberRepository) {
      return;
    }
    const adminMembers = await this.groupMemberRepository.find({
      select: { userId: true },
      where: {
        groupId: params.group.id,
        status: GroupMemberStatus.APPROVED,
        role: In([GroupMemberRole.OWNER, GroupMemberRole.ADMIN]),
      },
    });
    const recipients = [
      ...new Set(
        adminMembers
          .map((m) => m.userId)
          .filter((uid) => uid !== params.authorId),
      ),
    ];
    if (recipients.length === 0) return;

    const excerpt = summarizeAppealPostExcerpt(params.content);
    try {
      await Promise.all(
        recipients.map((recipientId) =>
          this.notificationsService!.createGroupNotice({
            recipientId,
            actorId: params.authorId,
            type: NotificationType.GROUP_POST_PENDING,
            title: `${params.authorName} đã gửi bài viết mới chờ duyệt trong nhóm ${params.group.name}`,
            description: `Nội dung: ${excerpt}`,
            targetPath: `/groups/${params.group.id}?tab=pending-posts`,
          }),
        ),
      );
    } catch (err) {
      this.logger.warn(
        `Không thể gửi thông báo bài viết chờ duyệt trong nhóm: ${(err as Error).message}`,
      );
    }
  }
}
