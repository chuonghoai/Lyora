import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Brackets, DataSource, In, IsNull, Repository } from 'typeorm';
import { PaginationMetaDto } from '../../common/dto/api-response.dto';
import { isAdminRole, UserRole } from '../../common/enums/role.enum';
import { UserBlocksService } from '../blocks/blocks.service';
import { ConversationMember } from '../conversations/entities/conversation-member.entity';
import { Conversation } from '../conversations/entities/conversation.entity';
import { ConversationType } from '../conversations/enums/conversation-type.enum';
import { Friendship } from '../friends/entities/friendship.entity';
import { FriendshipStatus } from '../friends/enums/friendship-status.enum';
import { Post } from '../posts/entities/post.entity';
import {
  PostModerationStatus,
  PostVisibility,
} from '../posts/enums/post.enums';
import { CloudinaryService } from '../posts/services/cloudinary.service';
import {
  exceedsLimit,
  getContentLimits,
} from '../system-settings/utils/content-limits.util';
import {
  type RealtimeMessagesActor,
  type RealtimeMessagesService,
} from '../realtime/realtime.constants';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { SupportConversationMember } from '../support/entities/support-conversation-member.entity';
import { SupportConversation } from '../support/entities/support-conversation.entity';
import { SupportRequest } from '../support/entities/support-request.entity';
import {
  SupportConversationStatus,
  SupportConversationType,
  SupportRequestStatus,
} from '../support/enums/support.enums';
import { User } from '../users/entities/user.entity';
import {
  type ConversationMediaFilterType,
  GetConversationMediaQueryDto,
} from './dto/get-conversation-media-query.dto';
import { GetMessagesQueryDto } from './dto/get-messages-query.dto';
import {
  ReactMessageDto,
  RemoveMessageReactionDto,
} from './dto/react-message.dto';
import { SendMessageDto } from './dto/send-message.dto';
import { MessageReaction } from './entities/message-reaction.entity';
import { Message } from './entities/message.entity';
import {
  MessageConversationScope,
  MessageReactionType,
  MessageType,
} from './enums/message.enums';
import type {
  ChatConversationTypeTag,
  ConversationMediaItemResponse,
  LastMessageSummary,
  MessageAttachment,
  MessageReactionBreakdown,
  MessageReactionSummary,
  MessageReactionUpdatedPayload,
  MessageReactorSummary,
  MessageReadEventPayload,
  MessageReplyPreview,
  MessageResponse,
  MessageSenderSummary,
  MessageSharedPostPreview,
  MessageTypingPayload,
  MessageUnreadSummaryResponse,
  PaginatedConversationMediaResponse,
  PaginatedMessagesResponse,
} from './interfaces/message.interface';

export const MAX_MESSAGE_REACTION_COUNT_PER_TYPE = 50;

const ALL_MESSAGE_REACTION_TYPES: readonly MessageReactionType[] = [
  MessageReactionType.LIKE,
  MessageReactionType.LOVE,
  MessageReactionType.HAHA,
  MessageReactionType.WOW,
  MessageReactionType.SAD,
  MessageReactionType.ANGRY,
];

export function createEmptyMessageReactionBreakdown(): MessageReactionBreakdown {
  return {
    [MessageReactionType.LIKE]: 0,
    [MessageReactionType.LOVE]: 0,
    [MessageReactionType.HAHA]: 0,
    [MessageReactionType.WOW]: 0,
    [MessageReactionType.SAD]: 0,
    [MessageReactionType.ANGRY]: 0,
  };
}

export function createEmptyMessageReactionSummary(): MessageReactionSummary {
  return {
    totalCount: 0,
    breakdown: createEmptyMessageReactionBreakdown(),
    topTypes: [],
    reactors: [],
  };
}

export function buildMessageReactionSummary(
  rows: MessageReaction[],
): MessageReactionSummary {
  if (!rows || rows.length === 0) {
    return createEmptyMessageReactionSummary();
  }

  const breakdown = createEmptyMessageReactionBreakdown();
  const latestByType = new Map<MessageReactionType, number>();
  const reactorMap = new Map<
    string,
    {
      userId: string;
      fullName: string;
      avatarUrl: string | null;
      role: UserRole;
      totalCount: number;
      lastReactionType: MessageReactionType;
      lastReactedMs: number;
      breakdown: Partial<Record<MessageReactionType, number>>;
    }
  >();

  let totalCount = 0;

  for (const row of rows) {
    const count = Math.max(1, Number(row.count ?? 1));
    const type = row.type;
    const updatedMs =
      row.updatedAt instanceof Date
        ? row.updatedAt.getTime()
        : new Date(row.updatedAt ?? Date.now()).getTime();

    totalCount += count;
    breakdown[type] = (breakdown[type] ?? 0) + count;
    if ((latestByType.get(type) ?? 0) < updatedMs) {
      latestByType.set(type, updatedMs);
    }

    const existing = reactorMap.get(row.userId);
    if (!existing) {
      reactorMap.set(row.userId, {
        userId: row.userId,
        fullName: row.user?.fullName ?? 'Người dùng Lyora',
        avatarUrl: row.user?.avatarUrl ?? null,
        role: row.user?.role ?? UserRole.CLIENT,
        totalCount: count,
        lastReactionType: type,
        lastReactedMs: updatedMs,
        breakdown: { [type]: count },
      });
    } else {
      existing.totalCount += count;
      existing.breakdown[type] = (existing.breakdown[type] ?? 0) + count;
      if (updatedMs >= existing.lastReactedMs) {
        existing.lastReactedMs = updatedMs;
        existing.lastReactionType = type;
      }
      if (row.user) {
        existing.fullName = row.user.fullName;
        existing.avatarUrl = row.user.avatarUrl ?? null;
        existing.role = row.user.role;
      }
    }
  }

  const topTypes = ALL_MESSAGE_REACTION_TYPES.filter(
    (type) => (breakdown[type] ?? 0) > 0,
  )
    .sort((a, b) => {
      const diff = (breakdown[b] ?? 0) - (breakdown[a] ?? 0);
      if (diff !== 0) return diff;
      return (latestByType.get(b) ?? 0) - (latestByType.get(a) ?? 0);
    })
    .slice(0, 3);

  const reactors: MessageReactorSummary[] = [...reactorMap.values()]
    .sort((a, b) => {
      if (b.lastReactedMs !== a.lastReactedMs) {
        return b.lastReactedMs - a.lastReactedMs;
      }
      return b.totalCount - a.totalCount;
    })
    .map((item) => ({
      userId: item.userId,
      fullName: item.fullName,
      avatarUrl: item.avatarUrl,
      role: item.role,
      totalCount: item.totalCount,
      lastReactionType: item.lastReactionType,
      lastReactedAt: new Date(item.lastReactedMs).toISOString(),
      breakdown: item.breakdown,
    }));

  return {
    totalCount,
    breakdown,
    topTypes,
    reactors,
  };
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const POST_LINK_UUID_PATTERN =
  /(?:\/posts?\/|[?&](?:post|postId)=)([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})/i;

const ALLOWED_MESSAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'audio/webm',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/ogg',
  'audio/mp4',
  'audio/aac',
  'audio/x-m4a',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'application/zip',
  'application/x-zip-compressed',
]);

const BLOCKED_ATTACHMENT_HOST_PATTERNS = [
  /^169\.254\./,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^metadata\.google\.internal$/i,
];

function isSafeAttachmentUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    const hostname = parsed.hostname.toLowerCase();
    const isDev =
      (process.env.NODE_ENV ?? 'dev').toLowerCase() === 'dev' ||
      (process.env.NODE_ENV ?? 'dev').toLowerCase() === 'development' ||
      (process.env.NODE_ENV ?? 'dev').toLowerCase() === 'test';

    if (!isDev && (hostname === 'localhost' || hostname.endsWith('.local'))) {
      return false;
    }
    if (
      BLOCKED_ATTACHMENT_HOST_PATTERNS.some((pattern) => pattern.test(hostname))
    ) {
      return false;
    }

    const allowedHostsEnv = (process.env.MESSAGE_ATTACHMENT_ALLOWED_HOSTS ?? '')
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean);
    if (allowedHostsEnv.length > 0) {
      return allowedHostsEnv.some(
        (allowed) => hostname === allowed || hostname.endsWith(`.${allowed}`),
      );
    }
    return true;
  } catch {
    return false;
  }
}

export function normalizeMessageMimeType(mimetype: string): string {
  return mimetype.split(';')[0].trim().toLowerCase();
}

export function isAllowedMessageMimeType(mimetype: string): boolean {
  return ALLOWED_MESSAGE_MIME_TYPES.has(normalizeMessageMimeType(mimetype));
}

function resolveAttachmentMediaType(
  mimetype: string,
): 'IMAGE' | 'VIDEO' | 'AUDIO' | 'FILE' {
  if (mimetype.startsWith('image/')) return 'IMAGE';
  if (mimetype.startsWith('audio/')) return 'AUDIO';
  if (mimetype.startsWith('video/')) return 'VIDEO';
  return 'FILE';
}

export function extractPostIdFromLinkInput(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (UUID_PATTERN.test(trimmed)) return trimmed;
  const matched = trimmed.match(POST_LINK_UUID_PATTERN);
  return matched?.[1] ?? null;
}

export function buildLastMessagePreviewText(
  type: MessageType,
  content: string,
  attachments: MessageAttachment[],
  isRecalled = false,
): string {
  if (isRecalled) {
    return 'Tin nhắn đã được thu hồi';
  }
  const trimmed = content.trim();
  if (type === MessageType.TEXT) {
    return trimmed.length > 100 ? `${trimmed.slice(0, 97)}...` : trimmed;
  }
  if (type === MessageType.IMAGE) {
    if (trimmed)
      return trimmed.length > 100 ? `${trimmed.slice(0, 97)}...` : trimmed;
    return attachments.length > 1
      ? `Đã gửi ${attachments.length} hình ảnh`
      : 'Đã gửi một hình ảnh';
  }
  if (type === MessageType.VIDEO) {
    if (trimmed)
      return trimmed.length > 100 ? `${trimmed.slice(0, 97)}...` : trimmed;
    return attachments.length > 1
      ? `Đã gửi ${attachments.length} video`
      : 'Đã gửi một video';
  }
  if (type === MessageType.AUDIO) {
    return 'Đã gửi một tin nhắn thoại';
  }
  if (type === MessageType.FILE) {
    if (attachments.length === 1 && attachments[0]?.fileName) {
      return `Tệp đính kèm: ${attachments[0].fileName}`;
    }
    return attachments.length > 1
      ? `Đã gửi ${attachments.length} tệp đính kèm`
      : 'Đã gửi một tệp đính kèm';
  }
  if (type === MessageType.POST) {
    return 'Đã chia sẻ một bài viết';
  }
  if (type === MessageType.SYSTEM) {
    return trimmed.length > 100 ? `${trimmed.slice(0, 97)}...` : trimmed;
  }
  return trimmed;
}

function toSenderSummary(user: User): MessageSenderSummary {
  return {
    id: user.id,
    fullName: user.fullName,
    avatarUrl: user.avatarUrl ?? null,
    role: user.role,
    isOnline: Boolean(user.isOnline),
  };
}

@Injectable()
export class MessagesService implements RealtimeMessagesService {
  private readonly logger = new Logger(MessagesService.name);

  constructor(
    @InjectRepository(Message)
    private readonly messageRepository: Repository<Message>,
    @InjectRepository(Conversation)
    private readonly conversationRepository: Repository<Conversation>,
    @InjectRepository(ConversationMember)
    private readonly conversationMemberRepository: Repository<ConversationMember>,
    @InjectRepository(SupportConversation)
    private readonly supportConversationRepository: Repository<SupportConversation>,
    @InjectRepository(SupportConversationMember)
    private readonly supportMemberRepository: Repository<SupportConversationMember>,
    @InjectRepository(SupportRequest)
    private readonly supportRequestRepository: Repository<SupportRequest>,
    @InjectRepository(Post)
    private readonly postRepository: Repository<Post>,
    @InjectRepository(Friendship)
    private readonly friendshipRepository: Repository<Friendship>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly cloudinaryService: CloudinaryService,
    private readonly realtimeGateway: RealtimeGateway,
    private readonly dataSource: DataSource,
    @Optional()
    private readonly userBlocksService?: UserBlocksService,
    @Optional()
    @InjectRepository(MessageReaction)
    private readonly messageReactionRepository?: Repository<MessageReaction>,
  ) {}

  async assertConversationAccess(
    user: RealtimeMessagesActor,
    scope: MessageConversationScope,
    conversationId: string,
    requireWritable = false,
  ): Promise<string[]> {
    const resolved = await this.resolveConversationAccess(
      user,
      scope,
      conversationId,
      requireWritable,
    );
    return resolved.memberIds;
  }

  private async resolveConversationAccess(
    user: RealtimeMessagesActor,
    scope: MessageConversationScope,
    conversationId: string,
    requireWritable = false,
  ): Promise<{
    memberIds: string[];
    conversationType?: ChatConversationTypeTag;
  }> {
    if (scope === MessageConversationScope.SOCIAL) {
      if (user.role !== UserRole.CLIENT) {
        throw new ForbiddenException(
          'Chỉ tài khoản người dùng mới được truy cập hội thoại cộng đồng',
        );
      }

      const [conversation, members] = await Promise.all([
        this.conversationRepository.findOne({
          where: { id: conversationId, deletedAt: IsNull() },
        }),
        this.conversationMemberRepository.find({
          where: { conversationId, deletedAt: IsNull() },
          select: ['userId'],
        }),
      ]);
      if (!conversation) {
        throw new NotFoundException('Không tìm thấy cuộc hội thoại');
      }

      const memberIds = (members ?? []).map((m) => m.userId);
      if (!memberIds.includes(user.id)) {
        throw new ForbiddenException(
          'Bạn không phải thành viên của cuộc hội thoại này',
        );
      }

      if (
        requireWritable &&
        conversation.type === ConversationType.DIRECT &&
        this.userBlocksService
      ) {
        const partnerId = memberIds.find((id) => id !== user.id);
        if (partnerId) {
          const blockStatus = await this.userBlocksService.getBlockStatus(
            user.id,
            partnerId,
          );
          if (blockStatus.isBlockedByTarget) {
            throw new ForbiddenException(
              'Bạn không thể nhắn tin cho người dùng này',
            );
          }
          if (blockStatus.isBlockedByMe) {
            throw new ForbiddenException(
              'Bạn đã chặn người dùng này. Hãy bỏ chặn để tiếp tục nhắn tin',
            );
          }
        }
      }

      return {
        memberIds,
        conversationType: conversation.type as
          ChatConversationTypeTag | undefined,
      };
    }

    // SUPPORT scope (Cả CLIENT và ADMIN đều có thể tham gia nếu là thành viên active)
    const [supportConversation, activeMembers, activeRequestsCount] =
      await Promise.all([
        this.supportConversationRepository.findOne({
          where: { id: conversationId, deletedAt: IsNull() },
        }),
        this.supportMemberRepository.find({
          where: { conversationId, isActive: true, deletedAt: IsNull() },
          select: ['userId'],
        }),
        requireWritable
          ? this.supportRequestRepository.count({
              where: {
                conversationId,
                status: In([
                  SupportRequestStatus.PENDING,
                  SupportRequestStatus.IN_PROGRESS,
                ]),
                deletedAt: IsNull(),
              },
            })
          : Promise.resolve(-1),
      ]);
    if (!supportConversation) {
      throw new NotFoundException('Không tìm thấy hội thoại hỗ trợ');
    }

    const activeMemberIds = (activeMembers ?? []).map((m) => m.userId);
    if (!activeMemberIds.includes(user.id)) {
      throw new ForbiddenException(
        'Bạn không có quyền truy cập cuộc hội thoại hỗ trợ này',
      );
    }

    if (requireWritable) {
      if (supportConversation.status === SupportConversationStatus.CLOSED) {
        throw new ForbiddenException(
          'Hội thoại này đã đóng, chỉ có thể xem lại lịch sử.',
        );
      }

      if (
        supportConversation.type === SupportConversationType.SUPPORT &&
        activeRequestsCount === 0
      ) {
        throw new ForbiddenException(
          'Tất cả yêu cầu hỗ trợ liên quan đã được xử lý xong. Hội thoại bị khóa gửi tin nhắn mới và chỉ cho phép xem lại lịch sử.',
        );
      }
    }

    return {
      memberIds: activeMemberIds,
      conversationType: supportConversation.type as
        ChatConversationTypeTag | undefined,
    };
  }

  async getUnreadSummary(
    user: RealtimeMessagesActor,
  ): Promise<MessageUnreadSummaryResponse> {
    const summary: MessageUnreadSummaryResponse = {
      total: 0,
      socialTotal: 0,
      direct: 0,
      group: 0,
      supportClient: 0,
      supportAdmin: 0,
      byConversation: {},
    };

    if (user.role === UserRole.CLIENT) {
      const socialRows = await this.conversationMemberRepository
        .createQueryBuilder('cm')
        .innerJoin(
          Conversation,
          'c',
          'c.id = cm.conversation_id AND c.deletedAt IS NULL',
        )
        .innerJoin(
          Message,
          'm',
          'm.social_conversation_id = c.id AND m.conversation_scope = :socialScope AND m.deletedAt IS NULL AND m.sender_id != :userId AND m.createdAt > COALESCE(cm.last_read_at, cm.joined_at)',
          {
            socialScope: MessageConversationScope.SOCIAL,
            userId: user.id,
          },
        )
        .where('cm.user_id = :userId', { userId: user.id })
        .andWhere('cm.deletedAt IS NULL')
        .select('c.id', 'conversationId')
        .addSelect('c.type', 'conversationType')
        .addSelect('COUNT(m.id)', 'unreadCount')
        .groupBy('c.id')
        .addGroupBy('c.type')
        .getRawMany<{
          conversationId: string;
          conversationType: string;
          unreadCount: string | number;
        }>();

      for (const row of socialRows) {
        const count = Math.max(0, Number(row.unreadCount ?? 0));
        if (count === 0) continue;
        summary.byConversation[`SOCIAL:${row.conversationId}`] = count;
        summary.socialTotal += count;
        if (row.conversationType === 'GROUP') {
          summary.group += count;
        } else {
          summary.direct += count;
        }
      }
    }

    const supportRows = await this.supportMemberRepository
      .createQueryBuilder('scm')
      .innerJoin(
        SupportConversation,
        'sc',
        'sc.id = scm.conversation_id AND sc.deletedAt IS NULL',
      )
      .innerJoin(
        Message,
        'm',
        'm.support_conversation_id = sc.id AND m.conversation_scope = :supportScope AND m.deletedAt IS NULL AND m.sender_id != :userId AND m.createdAt > COALESCE(scm.last_read_at, scm.joined_at)',
        {
          supportScope: MessageConversationScope.SUPPORT,
          userId: user.id,
        },
      )
      .where('scm.user_id = :userId', { userId: user.id })
      .andWhere('scm.is_active = true')
      .andWhere('scm.deletedAt IS NULL')
      .select('sc.id', 'conversationId')
      .addSelect('sc.type', 'conversationType')
      .addSelect('COUNT(m.id)', 'unreadCount')
      .groupBy('sc.id')
      .addGroupBy('sc.type')
      .getRawMany<{
        conversationId: string;
        conversationType: string;
        unreadCount: string | number;
      }>();

    for (const row of supportRows) {
      const count = Math.max(0, Number(row.unreadCount ?? 0));
      if (count === 0) continue;
      summary.byConversation[`SUPPORT:${row.conversationId}`] = count;
      if (
        row.conversationType === String(SupportConversationType.ADMIN_DIRECT) ||
        row.conversationType === String(SupportConversationType.ADMIN_GROUP)
      ) {
        summary.supportAdmin += count;
      } else {
        summary.supportClient += count;
      }
    }

    summary.total =
      summary.socialTotal + summary.supportClient + summary.supportAdmin;

    return summary;
  }

  async markConversationRead(
    user: RealtimeMessagesActor,
    scope: MessageConversationScope,
    conversationId: string,
  ): Promise<MessageReadEventPayload> {
    const { conversationType } = await this.resolveConversationAccess(
      user,
      scope,
      conversationId,
      false,
    );
    const readAt = new Date();

    if (scope === MessageConversationScope.SOCIAL) {
      if (typeof this.conversationMemberRepository.update === 'function') {
        let nextCheckpointAt: Date | undefined;

        if (
          typeof this.conversationMemberRepository.findOne === 'function' &&
          typeof this.messageRepository.createQueryBuilder === 'function'
        ) {
          const member = await this.conversationMemberRepository.findOne({
            where: { conversationId, userId: user.id, deletedAt: IsNull() },
            select: ['id', 'lastReadAt', 'joinedAt'],
          });
          if (member) {
            const previousReadCursor = member.lastReadAt ?? member.joinedAt;
            const hasUnreadFromOthers = await this.messageRepository
              .createQueryBuilder('m')
              .where('m.deletedAt IS NULL')
              .andWhere('m.conversationScope = :socialScope', {
                socialScope: MessageConversationScope.SOCIAL,
              })
              .andWhere('m.socialConversationId = :conversationId', {
                conversationId,
              })
              .andWhere('m.senderId != :userId', { userId: user.id })
              .andWhere('m.createdAt > :previousReadCursor', {
                previousReadCursor,
              })
              .select('m.id', 'id')
              .take(1)
              .getRawOne<{ id: string }>();

            if (hasUnreadFromOthers) {
              nextCheckpointAt = previousReadCursor;
            }
          }
        }

        await this.conversationMemberRepository.update(
          { conversationId, userId: user.id },
          nextCheckpointAt !== undefined
            ? { lastReadAt: readAt, lastUnreadCheckpointAt: nextCheckpointAt }
            : { lastReadAt: readAt },
        );
      }
    } else if (typeof this.supportMemberRepository.update === 'function') {
      await this.supportMemberRepository.update(
        { conversationId, userId: user.id, isActive: true },
        { lastReadAt: readAt },
      );
    }

    const eventPayload: MessageReadEventPayload = {
      scope,
      conversationId,
      ...(conversationType ? { conversationType } : {}),
      userId: user.id,
      readAt: readAt.toISOString(),
    };

    this.realtimeGateway.emitToUsers([user.id], 'message.read', eventPayload);
    return eventPayload;
  }

  async getMessages(
    user: RealtimeMessagesActor,
    scope: MessageConversationScope,
    conversationId: string,
    query: GetMessagesQueryDto,
  ): Promise<PaginatedMessagesResponse> {
    await this.assertConversationAccess(user, scope, conversationId, false);

    const limit = Math.min(100, Math.max(1, query.limit ?? 30));
    const qb = this.messageRepository
      .createQueryBuilder('m')
      .leftJoinAndSelect('m.sender', 'sender')
      .where('m.deletedAt IS NULL')
      .andWhere('m.conversationScope = :scope', { scope });

    if (scope === MessageConversationScope.SOCIAL) {
      qb.andWhere('m.socialConversationId = :conversationId', {
        conversationId,
      });
    } else {
      qb.andWhere('m.supportConversationId = :conversationId', {
        conversationId,
      });
    }

    if (query.beforeId) {
      const anchorWhere =
        scope === MessageConversationScope.SOCIAL
          ? {
              id: query.beforeId,
              conversationScope: scope,
              socialConversationId: conversationId,
              deletedAt: IsNull(),
            }
          : {
              id: query.beforeId,
              conversationScope: scope,
              supportConversationId: conversationId,
              deletedAt: IsNull(),
            };

      const anchor = await this.messageRepository.findOne({
        where: anchorWhere,
      });
      if (anchor) {
        qb.andWhere(
          new Brackets((cursorQb) => {
            cursorQb
              .where('m.createdAt < :anchorCreatedAt', {
                anchorCreatedAt: anchor.createdAt,
              })
              .orWhere(
                '(m.createdAt = :anchorCreatedAt AND m.id < :anchorId)',
                {
                  anchorCreatedAt: anchor.createdAt,
                  anchorId: anchor.id,
                },
              );
          }),
        );
      }
    }

    const rows = await qb
      .orderBy('m.createdAt', 'DESC')
      .addOrderBy('m.id', 'DESC')
      .take(limit + 1)
      .getMany();

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const chronologicalRows = [...pageRows].reverse();

    const items = await this.hydrateMessageResponses(chronologicalRows, user);
    const nextBeforeId =
      hasMore && chronologicalRows.length > 0 ? chronologicalRows[0].id : null;

    return {
      items,
      hasMore,
      nextBeforeId,
    };
  }

  async getConversationMedia(
    user: RealtimeMessagesActor,
    scope: MessageConversationScope,
    conversationId: string,
    query: GetConversationMediaQueryDto,
  ): Promise<PaginatedConversationMediaResponse> {
    await this.assertConversationAccess(user, scope, conversationId, false);

    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 24));
    const filterType: ConversationMediaFilterType = query.type ?? 'ALL';
    const allMediaTypes = [
      MessageType.IMAGE,
      MessageType.VIDEO,
      MessageType.AUDIO,
      MessageType.FILE,
      MessageType.POST,
    ];
    const targetTypes =
      filterType === 'ALL'
        ? allMediaTypes
        : [filterType as unknown as MessageType];

    // 1. Đếm tổng số item theo từng loại trực tiếp trong SQL (trả tối đa 5 dòng)
    const counts = { all: 0, image: 0, video: 0, audio: 0, file: 0, post: 0 };
    const countQb = this.messageRepository
      .createQueryBuilder('m')
      .where('m.deletedAt IS NULL')
      .andWhere('m.isRecalled = false')
      .andWhere('m.conversationScope = :scope', { scope })
      .andWhere('m.type IN (:...allMediaTypes)', { allMediaTypes });

    if (scope === MessageConversationScope.SOCIAL) {
      countQb.andWhere('m.socialConversationId = :conversationId', {
        conversationId,
      });
    } else {
      countQb.andWhere('m.supportConversationId = :conversationId', {
        conversationId,
      });
    }

    let countsResolvedBySql = false;
    if (
      typeof countQb.select === 'function' &&
      typeof countQb.addSelect === 'function' &&
      typeof countQb.groupBy === 'function' &&
      typeof countQb.getRawMany === 'function'
    ) {
      const rawCounts = await countQb
        .select('m.type', 'type')
        .addSelect(
          `SUM(CASE WHEN m.type = 'POST' THEN 1 ELSE COALESCE(jsonb_array_length(m.attachments), 0) END)`,
          'itemCount',
        )
        .groupBy('m.type')
        .getRawMany<{ type: string; itemCount: string | number }>();

      for (const entry of rawCounts) {
        const num = Math.max(0, Number(entry.itemCount ?? 0));
        counts.all += num;
        if (entry.type === String(MessageType.IMAGE)) counts.image += num;
        else if (entry.type === String(MessageType.VIDEO)) counts.video += num;
        else if (entry.type === String(MessageType.AUDIO)) counts.audio += num;
        else if (entry.type === String(MessageType.FILE)) counts.file += num;
        else if (entry.type === String(MessageType.POST)) counts.post += num;
      }
      countsResolvedBySql = true;
    }

    // 2. Truy vấn có giới hạn (mỗi tin nhắn media/post có >= 1 item nên chỉ cần tối đa page * limit dòng)
    const qb = this.messageRepository
      .createQueryBuilder('m')
      .leftJoinAndSelect('m.sender', 'sender')
      .where('m.deletedAt IS NULL')
      .andWhere('m.isRecalled = false')
      .andWhere('m.conversationScope = :scope', { scope })
      .andWhere('m.type IN (:...mediaTypes)', {
        mediaTypes: countsResolvedBySql ? targetTypes : allMediaTypes,
      });

    if (scope === MessageConversationScope.SOCIAL) {
      qb.andWhere('m.socialConversationId = :conversationId', {
        conversationId,
      });
    } else {
      qb.andWhere('m.supportConversationId = :conversationId', {
        conversationId,
      });
    }

    qb.orderBy('m.createdAt', 'DESC').addOrderBy('m.id', 'DESC');
    if (countsResolvedBySql) {
      if (filterType === 'POST' && typeof qb.skip === 'function') {
        qb.skip((page - 1) * limit).take(limit);
      } else {
        qb.take(page * limit);
      }
    }

    const rows = await qb.getMany();

    const flattened: ConversationMediaItemResponse[] = [];
    for (const row of rows) {
      const senderName = row.sender?.fullName ?? 'Người dùng Lyora';
      const senderAvatarUrl = row.sender?.avatarUrl ?? null;
      const createdAt = row.createdAt.toISOString();

      if (row.type === MessageType.POST) {
        if (!countsResolvedBySql) {
          counts.all += 1;
          counts.post += 1;
        }
        flattened.push({
          id: `post-${row.id}`,
          messageId: row.id,
          type: 'POST',
          url: row.sharedPostUrl ?? null,
          thumbnailUrl: null,
          fileName: null,
          mimeType: null,
          size: null,
          duration: null,
          sharedPost: row.sharedPostId
            ? { id: row.sharedPostId, isUnavailable: true }
            : {
                id: extractPostIdFromLinkInput(row.sharedPostUrl) ?? '',
                isUnavailable: true,
              },
          createdAt,
          senderId: row.senderId,
          senderName,
          senderAvatarUrl,
        });
        continue;
      }

      const attachments = Array.isArray(row.attachments) ? row.attachments : [];
      for (let i = 0; i < attachments.length; i += 1) {
        const att = attachments[i];
        if (!countsResolvedBySql) {
          counts.all += 1;
          if (att.type === 'IMAGE') counts.image += 1;
          else if (att.type === 'VIDEO') counts.video += 1;
          else if (att.type === 'AUDIO') counts.audio += 1;
          else if (att.type === 'FILE') counts.file += 1;
        }

        flattened.push({
          id: att.id || `${row.id}-${i}`,
          messageId: row.id,
          type: att.type,
          url: att.url,
          thumbnailUrl: att.thumbnailUrl ?? null,
          fileName: att.fileName ?? null,
          mimeType: att.mimeType ?? null,
          size: att.size ?? null,
          duration: att.duration ?? null,
          sharedPost: null,
          createdAt,
          senderId: row.senderId,
          senderName,
          senderAvatarUrl,
        });
      }
    }

    const filtered =
      filterType === 'ALL'
        ? flattened
        : flattened.filter((item) => item.type === filterType);

    const start =
      countsResolvedBySql && filterType === 'POST' ? 0 : (page - 1) * limit;
    const pagedItems = filtered.slice(start, start + limit);

    // 3. Chỉ hydrate bài viết cho các item POST nằm trên trang hiện tại
    const pagedPostIds = pagedItems
      .filter((item) => item.type === 'POST' && item.sharedPost?.id)
      .map((item) => item.sharedPost!.id);
    if (pagedPostIds.length > 0) {
      const postPreviewMap = await this.loadPostPreviewsMap(pagedPostIds, user);
      for (const item of pagedItems) {
        if (item.type === 'POST' && item.sharedPost?.id) {
          item.sharedPost = postPreviewMap.get(item.sharedPost.id) ?? {
            id: item.sharedPost.id,
            isUnavailable: true,
          };
        }
      }
    }

    const totalForFilter = countsResolvedBySql
      ? filterType === 'ALL'
        ? counts.all
        : filterType === 'IMAGE'
          ? counts.image
          : filterType === 'VIDEO'
            ? counts.video
            : filterType === 'AUDIO'
              ? counts.audio
              : filterType === 'FILE'
                ? counts.file
                : counts.post
      : filtered.length;

    return {
      items: pagedItems,
      counts,
      meta: new PaginationMetaDto(page, limit, totalForFilter),
    };
  }

  async resolvePostPreview(
    user: RealtimeMessagesActor,
    postId: string,
  ): Promise<MessageSharedPostPreview> {
    const map = await this.loadPostPreviewsMap([postId], user);
    const preview = map.get(postId);
    if (!preview || preview.isUnavailable) {
      throw new NotFoundException(
        'Không tìm thấy bài viết hoặc bạn không có quyền xem bài viết này',
      );
    }
    return preview;
  }

  async resolvePostPreviewsMap(
    user: RealtimeMessagesActor,
    postIds: string[],
  ): Promise<Map<string, MessageSharedPostPreview>> {
    return this.loadPostPreviewsMap(postIds, user);
  }

  async uploadMessageMedia(
    files: Express.Multer.File[],
  ): Promise<MessageAttachment[]> {
    if (!files || files.length === 0) {
      throw new BadRequestException('Vui lòng chọn ít nhất một tệp để tải lên');
    }
    const maxFiles = getContentLimits().messageMaxFiles;
    if (exceedsLimit(files.length, maxFiles)) {
      throw new BadRequestException(
        `Mỗi lần chỉ được tải lên tối đa ${maxFiles} tệp`,
      );
    }

    if (!this.cloudinaryService.isConfigured) {
      this.logger.error(
        'Cloudinary chưa được cấu hình. Không thể tải tệp tin nhắn.',
      );
      throw new BadRequestException(
        'Dịch vụ lưu trữ phương tiện chưa sẵn sàng. Vui lòng thử lại sau.',
      );
    }

    return Promise.all(
      files.map(async (file) => {
        const mimeType = normalizeMessageMimeType(file.mimetype);
        if (!isAllowedMessageMimeType(mimeType)) {
          throw new BadRequestException(
            'Định dạng tệp không được hỗ trợ. Chỉ hỗ trợ ảnh, video hoặc bản ghi âm hợp lệ.',
          );
        }

        const normalizedFile = { ...file, mimetype: mimeType };
        const uploaded = await this.cloudinaryService.uploadStream(
          normalizedFile,
          'lyora/messages',
        );
        const type = resolveAttachmentMediaType(mimeType);

        return {
          id: uploaded.publicId,
          type,
          url: uploaded.url,
          thumbnailUrl: null,
          fileName: file.originalname || null,
          mimeType,
          size: uploaded.size ?? file.size ?? null,
          duration: uploaded.duration ?? null,
        };
      }),
    );
  }

  async sendMessageRealtime(
    user: RealtimeMessagesActor,
    rawPayload: unknown,
  ): Promise<MessageResponse> {
    const dto = plainToInstance(SendMessageDto, rawPayload);
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: false,
    });
    if (errors.length > 0) {
      const firstConstraints = errors[0].constraints;
      const firstMessage = firstConstraints
        ? Object.values(firstConstraints)[0]
        : 'Dữ liệu tin nhắn không hợp lệ';
      throw new BadRequestException(firstMessage);
    }

    const trimmedClientMsgId = dto.clientMessageId?.trim() || null;
    const [{ memberIds, conversationType }, existing, replyTarget, senderUser] =
      await Promise.all([
        this.resolveConversationAccess(
          user,
          dto.scope,
          dto.conversationId,
          true,
        ),
        trimmedClientMsgId
          ? this.messageRepository.findOne({
              where: {
                senderId: user.id,
                clientMessageId: trimmedClientMsgId,
                deletedAt: IsNull(),
              },
              relations: ['sender'],
            })
          : Promise.resolve(null),
        dto.replyToMessageId
          ? this.messageRepository.findOne({
              where: { id: dto.replyToMessageId, deletedAt: IsNull() },
            })
          : Promise.resolve(null),
        typeof this.userRepository.findOne === 'function'
          ? this.userRepository.findOne({
              where: { id: user.id },
              select: ['id', 'fullName', 'avatarUrl', 'role', 'isOnline'],
            })
          : Promise.resolve(null),
      ]);

    if (trimmedClientMsgId && existing) {
      const existingConvId =
        existing.conversationScope === MessageConversationScope.SOCIAL
          ? existing.socialConversationId
          : existing.supportConversationId;
      if (
        existing.conversationScope === dto.scope &&
        existingConvId === dto.conversationId
      ) {
        const [hydrated] = await this.hydrateMessageResponses([existing], user);
        return hydrated;
      }
    }

    const trimmedContent = (dto.content ?? '').trim();
    const attachments: MessageAttachment[] = (dto.attachments ?? []).map(
      (att) => ({
        id: att.id,
        type: att.type,
        url: att.url,
        thumbnailUrl: att.thumbnailUrl ?? null,
        fileName: att.fileName ?? null,
        mimeType: att.mimeType ?? null,
        size: att.size ?? null,
        duration: att.duration ?? null,
      }),
    );

    let resolvedPostId: string | null = null;
    let resolvedPostUrl: string | null = dto.sharedPostUrl?.trim() || null;

    if (dto.type === MessageType.SYSTEM) {
      throw new BadRequestException(
        'Không thể gửi trực tiếp tin nhắn hệ thống',
      );
    }

    if (dto.type === MessageType.TEXT) {
      if (trimmedContent.length === 0) {
        throw new BadRequestException('Nội dung tin nhắn không được để trống');
      }
    } else if (
      dto.type === MessageType.IMAGE ||
      dto.type === MessageType.VIDEO ||
      dto.type === MessageType.AUDIO ||
      dto.type === MessageType.FILE
    ) {
      if (attachments.length === 0) {
        throw new BadRequestException(
          'Tin nhắn phương tiện cần ít nhất một tệp đính kèm hợp lệ',
        );
      }
      const invalidAttachment = attachments.some(
        (att) => String(att.type) !== String(dto.type),
      );
      if (invalidAttachment) {
        throw new BadRequestException(
          'Loại tệp đính kèm không khớp với loại tin nhắn đã chọn',
        );
      }
      const unsafeAttachmentUrl = attachments.some(
        (att) =>
          !isSafeAttachmentUrl(att.url) ||
          (Boolean(att.thumbnailUrl) &&
            !isSafeAttachmentUrl(att.thumbnailUrl as string)),
      );
      if (unsafeAttachmentUrl) {
        throw new BadRequestException(
          'Đường dẫn tệp đính kèm không hợp lệ hoặc không được phép sử dụng',
        );
      }
    } else if (dto.type === MessageType.POST) {
      const candidatePostId =
        dto.sharedPostId ?? extractPostIdFromLinkInput(resolvedPostUrl);
      if (!candidatePostId || !UUID_PATTERN.test(candidatePostId)) {
        throw new BadRequestException(
          'Đường dẫn hoặc mã bài viết không hợp lệ',
        );
      }
      await this.resolvePostPreview(user, candidatePostId);
      resolvedPostId = candidatePostId;
      resolvedPostUrl = `/post/${candidatePostId}`;
    }

    let resolvedReplyToMessageId: string | null = null;
    if (dto.replyToMessageId) {
      const replyConvId = replyTarget
        ? String(replyTarget.conversationScope) ===
          String(MessageConversationScope.SOCIAL)
          ? replyTarget.socialConversationId
          : replyTarget.supportConversationId
        : null;
      if (
        !replyTarget ||
        String(replyTarget.conversationScope) !== String(dto.scope) ||
        replyConvId !== dto.conversationId
      ) {
        throw new BadRequestException(
          'Tin nhắn được trả lời không thuộc hội thoại này',
        );
      }
      resolvedReplyToMessageId = replyTarget.id;
    }

    const savedMessage = await this.dataSource.transaction(async (manager) => {
      const msgRepo = manager.getRepository(Message);
      const created = msgRepo.create({
        conversationScope: dto.scope,
        socialConversationId:
          dto.scope === MessageConversationScope.SOCIAL
            ? dto.conversationId
            : null,
        supportConversationId:
          dto.scope === MessageConversationScope.SUPPORT
            ? dto.conversationId
            : null,
        senderId: user.id,
        type: dto.type,
        content: trimmedContent,
        attachments,
        sharedPostId: resolvedPostId,
        sharedPostUrl: resolvedPostUrl,
        replyToMessageId: resolvedReplyToMessageId,
        clientMessageId: trimmedClientMsgId,
      });

      const persisted = await msgRepo.save(created);

      if (dto.scope === MessageConversationScope.SOCIAL) {
        await manager
          .getRepository(Conversation)
          .update({ id: dto.conversationId }, { updatedAt: new Date() });
      } else {
        await manager
          .getRepository(SupportConversation)
          .update({ id: dto.conversationId }, { updatedAt: new Date() });
      }

      return persisted;
    });

    let messageToHydrate: Message;
    if (senderUser) {
      savedMessage.sender = senderUser;
      messageToHydrate = savedMessage;
    } else {
      const loaded = await this.messageRepository.findOne({
        where: { id: savedMessage.id },
        relations: ['sender'],
      });
      messageToHydrate = loaded ?? savedMessage;
    }

    const [hydrated] = await this.hydrateMessageResponses(
      [messageToHydrate],
      user,
    );
    const response: MessageResponse = {
      ...hydrated,
      ...(conversationType ? { conversationType } : {}),
    };

    // Phát tin nhắn realtime tới toàn bộ thành viên trong hội thoại (lọc quyền xem bài viết theo từng người nhận)
    await this.emitMessageCreatedWithPostPrivacy(memberIds, user, response);

    // Cập nhật lastReadAt bất đồng bộ để không chặn Socket ACK và phát tin nhắn realtime
    const lastReadUpdate =
      dto.scope === MessageConversationScope.SOCIAL
        ? typeof this.conversationMemberRepository.update === 'function'
          ? this.conversationMemberRepository.update(
              { conversationId: dto.conversationId, userId: user.id },
              { lastReadAt: savedMessage.createdAt },
            )
          : null
        : typeof this.supportMemberRepository.update === 'function'
          ? this.supportMemberRepository.update(
              {
                conversationId: dto.conversationId,
                userId: user.id,
                isActive: true,
              },
              { lastReadAt: savedMessage.createdAt },
            )
          : null;

    if (lastReadUpdate) {
      void Promise.resolve(lastReadUpdate).catch((err: unknown) => {
        this.logger.warn(
          `Không thể cập nhật trạng thái đã đọc sau khi gửi tin nhắn: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      });
    }

    return response;
  }

  private needsPerRecipientPostPrivacyFilter(
    response: MessageResponse,
  ): boolean {
    const checkPost = (preview?: MessageSharedPostPreview | null): boolean => {
      if (!preview || preview.isUnavailable) return false;
      // Luôn lọc theo từng người nhận khi có UserBlocksService (vì bài PUBLIC của người bị chặn cũng cần ẩn)
      if (this.userBlocksService) return true;
      return (
        preview.visibility !== PostVisibility.PUBLIC ||
        preview.moderationStatus !== PostModerationStatus.ACTIVE
      );
    };
    return (
      checkPost(response.sharedPost) || checkPost(response.replyTo?.sharedPost)
    );
  }

  private async emitMessageCreatedWithPostPrivacy(
    memberIds: string[],
    sender: RealtimeMessagesActor,
    senderResponse: MessageResponse,
  ): Promise<void> {
    if (!this.needsPerRecipientPostPrivacyFilter(senderResponse)) {
      this.realtimeGateway.emitToUsers(
        memberIds,
        'message.created',
        senderResponse,
      );
      return;
    }

    const uniqueMembers = [...new Set(memberIds)];
    const otherRecipientIds = uniqueMembers.filter((id) => id !== sender.id);

    // Người gửi luôn nhận đúng payload đã hydrate theo quyền của chính mình
    if (uniqueMembers.includes(sender.id)) {
      this.realtimeGateway.emitToUsers(
        [sender.id],
        'message.created',
        senderResponse,
      );
    }

    if (otherRecipientIds.length === 0) return;

    const involvedPostIds = [
      ...new Set(
        [
          senderResponse.sharedPost?.id,
          senderResponse.replyTo?.sharedPost?.id,
        ].filter((id): id is string => Boolean(id)),
      ),
    ];

    const [posts, recipientUsers, friendships] = await Promise.all([
      involvedPostIds.length > 0
        ? this.postRepository.find({
            where: { id: In(involvedPostIds), deletedAt: IsNull() },
          })
        : Promise.resolve([]),
      this.userRepository.find({
        where: { id: In(otherRecipientIds) },
        select: ['id', 'role'],
      }),
      this.friendshipRepository.find({
        where: [
          {
            userId: In(otherRecipientIds),
            status: FriendshipStatus.ACCEPTED,
            deletedAt: IsNull(),
          },
          {
            friendId: In(otherRecipientIds),
            status: FriendshipStatus.ACCEPTED,
            deletedAt: IsNull(),
          },
        ],
        select: ['userId', 'friendId'],
      }),
    ]);

    const postById = new Map(posts.map((p) => [p.id, p]));
    const postAuthorIds = [...new Set(posts.map((p) => p.authorId))];
    const blockedAuthorsByRecipient =
      this.userBlocksService && postAuthorIds.length > 0
        ? await this.userBlocksService.getBlockedAuthorIdsMapForViewers(
            otherRecipientIds,
            postAuthorIds,
          )
        : new Map<string, Set<string>>();
    const roleByUserId = new Map(recipientUsers.map((u) => [u.id, u.role]));
    const friendSetsByUserId = new Map<string, Set<string>>();
    for (const rid of otherRecipientIds) {
      friendSetsByUserId.set(rid, new Set<string>());
    }
    for (const f of friendships) {
      friendSetsByUserId.get(f.userId)?.add(f.friendId);
      friendSetsByUserId.get(f.friendId)?.add(f.userId);
    }

    const maskIfDenied = (
      preview: MessageSharedPostPreview | null | undefined,
      viewer: RealtimeMessagesActor,
      friendIds: Set<string>,
      blockedAuthorIds: Set<string>,
    ): MessageSharedPostPreview | null => {
      if (!preview) return null;
      if (preview.isUnavailable) return preview;
      const postEntity = postById.get(preview.id);
      if (
        !postEntity ||
        !this.canViewerAccessPost(
          postEntity,
          viewer,
          friendIds,
          blockedAuthorIds,
        )
      ) {
        return { id: preview.id, isUnavailable: true };
      }
      return preview;
    };

    for (const recipientId of otherRecipientIds) {
      const recipientActor: RealtimeMessagesActor = {
        id: recipientId,
        role: roleByUserId.get(recipientId) ?? UserRole.CLIENT,
      };
      const recipientFriends =
        friendSetsByUserId.get(recipientId) ?? new Set<string>();
      const recipientBlockedAuthors =
        blockedAuthorsByRecipient.get(recipientId) ?? new Set<string>();

      const tailoredSharedPost = maskIfDenied(
        senderResponse.sharedPost,
        recipientActor,
        recipientFriends,
        recipientBlockedAuthors,
      );
      const tailoredReplyTo = senderResponse.replyTo
        ? {
            ...senderResponse.replyTo,
            ...(senderResponse.replyTo.sharedPost !== undefined
              ? {
                  sharedPost: maskIfDenied(
                    senderResponse.replyTo.sharedPost,
                    recipientActor,
                    recipientFriends,
                    recipientBlockedAuthors,
                  ),
                }
              : {}),
          }
        : null;

      const tailoredPayload: MessageResponse = {
        ...senderResponse,
        sharedPost: tailoredSharedPost,
        replyTo: tailoredReplyTo,
      };

      this.realtimeGateway.emitToUsers(
        [recipientId],
        'message.created',
        tailoredPayload,
      );
    }
  }

  async handleTypingEvent(
    user: RealtimeMessagesActor,
    rawPayload: unknown,
    isTyping: boolean,
  ): Promise<void> {
    if (!rawPayload || typeof rawPayload !== 'object') return;
    const candidate = rawPayload as {
      scope?: unknown;
      conversationId?: unknown;
    };
    if (
      candidate.scope !== MessageConversationScope.SOCIAL &&
      candidate.scope !== MessageConversationScope.SUPPORT
    ) {
      return;
    }
    if (
      typeof candidate.conversationId !== 'string' ||
      !UUID_PATTERN.test(candidate.conversationId)
    ) {
      return;
    }

    const [memberIds, sender] = await Promise.all([
      this.assertConversationAccess(
        user,
        candidate.scope,
        candidate.conversationId,
        true,
      ),
      this.userRepository.findOne({
        where: { id: user.id },
        select: ['id', 'fullName', 'avatarUrl'],
      }),
    ]);

    const recipients = memberIds.filter((id) => id !== user.id);
    if (recipients.length === 0) return;

    const payload: MessageTypingPayload = {
      scope: candidate.scope,
      conversationId: candidate.conversationId,
      userId: user.id,
      fullName: sender?.fullName ?? 'Người dùng Lyora',
      avatarUrl: sender?.avatarUrl ?? null,
      isTyping,
    };

    this.realtimeGateway.emitToUsers(recipients, 'message.typing', payload);
  }

  async reactMessageRealtime(
    user: RealtimeMessagesActor,
    rawPayload: unknown,
  ): Promise<MessageReactionUpdatedPayload> {
    const dto = plainToInstance(ReactMessageDto, rawPayload);
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: false,
    });
    if (errors.length > 0) {
      const firstConstraints = errors[0].constraints;
      const firstMessage = firstConstraints
        ? Object.values(firstConstraints)[0]
        : 'Dữ liệu thả cảm xúc tin nhắn không hợp lệ';
      throw new BadRequestException(firstMessage);
    }

    return this.reactToMessage(user, dto.messageId, dto.type);
  }

  async removeMessageReactionRealtime(
    user: RealtimeMessagesActor,
    rawPayload: unknown,
  ): Promise<MessageReactionUpdatedPayload> {
    const dto = plainToInstance(RemoveMessageReactionDto, rawPayload);
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: false,
    });
    if (errors.length > 0) {
      const firstConstraints = errors[0].constraints;
      const firstMessage = firstConstraints
        ? Object.values(firstConstraints)[0]
        : 'Dữ liệu gỡ cảm xúc tin nhắn không hợp lệ';
      throw new BadRequestException(firstMessage);
    }

    return this.removeMessageReaction(user, dto.messageId, dto.type);
  }

  async getMessageReactions(
    user: RealtimeMessagesActor,
    messageId: string,
  ): Promise<MessageReactionSummary> {
    const message = await this.findMessageOrThrow(messageId);
    const conversationId =
      message.conversationScope === MessageConversationScope.SOCIAL
        ? message.socialConversationId
        : message.supportConversationId;
    if (!conversationId) {
      throw new NotFoundException('Không tìm thấy tin nhắn');
    }

    await this.resolveConversationAccess(
      user,
      message.conversationScope,
      conversationId,
      false,
    );

    const reactionsMap = await this.loadMessageReactionsMap([message.id]);
    return reactionsMap.get(message.id) ?? createEmptyMessageReactionSummary();
  }

  async reactToMessage(
    user: RealtimeMessagesActor,
    messageId: string,
    type: MessageReactionType,
  ): Promise<MessageReactionUpdatedPayload> {
    if (!this.messageReactionRepository) {
      throw new BadRequestException(
        'Tính năng thả cảm xúc tin nhắn hiện chưa khả dụng',
      );
    }

    const message = await this.findMessageOrThrow(messageId);
    const conversationId =
      message.conversationScope === MessageConversationScope.SOCIAL
        ? message.socialConversationId
        : message.supportConversationId;
    if (!conversationId) {
      throw new NotFoundException('Không tìm thấy tin nhắn');
    }

    const { memberIds } = await this.resolveConversationAccess(
      user,
      message.conversationScope,
      conversationId,
      true,
    );

    await this.upsertMessageReaction(message.id, user.id, type);

    const [reactionsMap, actor] = await Promise.all([
      this.loadMessageReactionsMap([message.id]),
      this.userRepository.findOne({
        where: { id: user.id },
        select: ['id', 'fullName'],
      }),
    ]);

    const summary =
      reactionsMap.get(message.id) ?? createEmptyMessageReactionSummary();

    const payload: MessageReactionUpdatedPayload = {
      scope: message.conversationScope,
      conversationId,
      messageId: message.id,
      actorId: user.id,
      actorName: actor?.fullName ?? 'Người dùng Lyora',
      action: 'ADD',
      reactionType: type,
      reactions: summary,
    };

    this.realtimeGateway.emitToUsers(
      memberIds,
      'message.reaction.updated',
      payload,
    );

    return payload;
  }

  async removeMessageReaction(
    user: RealtimeMessagesActor,
    messageId: string,
    type?: MessageReactionType,
  ): Promise<MessageReactionUpdatedPayload> {
    if (!this.messageReactionRepository) {
      throw new BadRequestException(
        'Tính năng thả cảm xúc tin nhắn hiện chưa khả dụng',
      );
    }

    const message = await this.findMessageOrThrow(messageId);
    const conversationId =
      message.conversationScope === MessageConversationScope.SOCIAL
        ? message.socialConversationId
        : message.supportConversationId;
    if (!conversationId) {
      throw new NotFoundException('Không tìm thấy tin nhắn');
    }

    const { memberIds } = await this.resolveConversationAccess(
      user,
      message.conversationScope,
      conversationId,
      true,
    );

    if (type) {
      await this.messageReactionRepository.delete({
        messageId: message.id,
        userId: user.id,
        type,
      });
    } else {
      await this.messageReactionRepository.delete({
        messageId: message.id,
        userId: user.id,
      });
    }

    const [reactionsMap, actor] = await Promise.all([
      this.loadMessageReactionsMap([message.id]),
      this.userRepository.findOne({
        where: { id: user.id },
        select: ['id', 'fullName'],
      }),
    ]);

    const summary =
      reactionsMap.get(message.id) ?? createEmptyMessageReactionSummary();

    const payload: MessageReactionUpdatedPayload = {
      scope: message.conversationScope,
      conversationId,
      messageId: message.id,
      actorId: user.id,
      actorName: actor?.fullName ?? 'Người dùng Lyora',
      action: 'REMOVE',
      reactionType: type ?? null,
      reactions: summary,
    };

    this.realtimeGateway.emitToUsers(
      memberIds,
      'message.reaction.updated',
      payload,
    );

    return payload;
  }

  private async findMessageOrThrow(messageId: string): Promise<Message> {
    if (!UUID_PATTERN.test(messageId)) {
      throw new BadRequestException('Mã tin nhắn không hợp lệ');
    }
    const message = await this.messageRepository.findOne({
      where: { id: messageId, deletedAt: IsNull() },
    });
    if (!message) {
      throw new NotFoundException('Không tìm thấy tin nhắn');
    }
    return message;
  }

  private async upsertMessageReaction(
    messageId: string,
    userId: string,
    type: MessageReactionType,
  ): Promise<void> {
    if (!this.messageReactionRepository) return;

    const persistIncrement = async () => {
      const existing = await this.messageReactionRepository!.findOne({
        where: { messageId, userId, type, deletedAt: IsNull() },
      });

      if (existing) {
        existing.count = Math.min(
          MAX_MESSAGE_REACTION_COUNT_PER_TYPE,
          Math.max(1, Number(existing.count ?? 1)) + 1,
        );
        existing.updatedAt = new Date();
        await this.messageReactionRepository!.save(existing);
        return;
      }

      const created = this.messageReactionRepository!.create({
        messageId,
        userId,
        type,
        count: 1,
      });
      await this.messageReactionRepository!.save(created);
    };

    try {
      await persistIncrement();
    } catch (error: unknown) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === '23505') {
        await persistIncrement();
        return;
      }
      throw error;
    }
  }

  private async loadMessageReactionsMap(
    messageIds: string[],
  ): Promise<Map<string, MessageReactionSummary>> {
    const result = new Map<string, MessageReactionSummary>();
    const uniqueIds = [...new Set(messageIds.filter(Boolean))];
    if (uniqueIds.length === 0 || !this.messageReactionRepository) {
      return result;
    }

    const rows = await this.messageReactionRepository.find({
      where: { messageId: In(uniqueIds), deletedAt: IsNull() },
      relations: ['user'],
      order: { updatedAt: 'DESC' },
    });

    const grouped = new Map<string, MessageReaction[]>();
    for (const row of rows) {
      const bucket = grouped.get(row.messageId);
      if (bucket) {
        bucket.push(row);
      } else {
        grouped.set(row.messageId, [row]);
      }
    }

    for (const [msgId, msgRows] of grouped.entries()) {
      result.set(msgId, buildMessageReactionSummary(msgRows));
    }

    return result;
  }

  async getLastMessagesByConversationIds(
    scope: MessageConversationScope,
    conversationIds: string[],
  ): Promise<Map<string, LastMessageSummary>> {
    const map = new Map<string, LastMessageSummary>();
    if (conversationIds.length === 0) return map;

    const col =
      scope === MessageConversationScope.SOCIAL
        ? 'm.socialConversationId'
        : 'm.supportConversationId';

    const qb = this.messageRepository
      .createQueryBuilder('m')
      .leftJoinAndSelect('m.sender', 'sender')
      .where('m.deletedAt IS NULL')
      .andWhere('m.conversationScope = :scope', { scope })
      .andWhere(`${col} IN (:...conversationIds)`, { conversationIds });

    if (typeof qb.distinctOn === 'function') {
      qb.distinctOn([col])
        .orderBy(col, 'ASC')
        .addOrderBy('m.createdAt', 'DESC')
        .addOrderBy('m.id', 'DESC');
    } else {
      qb.orderBy('m.createdAt', 'DESC').addOrderBy('m.id', 'DESC');
    }

    const rows = await qb.getMany();

    for (const row of rows) {
      const convId =
        scope === MessageConversationScope.SOCIAL
          ? row.socialConversationId
          : row.supportConversationId;
      if (!convId || map.has(convId)) continue;

      const attachments = Array.isArray(row.attachments) ? row.attachments : [];
      map.set(convId, {
        id: row.id,
        type: row.type,
        content: row.isRecalled ? 'Tin nhắn đã được thu hồi' : row.content,
        previewText: buildLastMessagePreviewText(
          row.type,
          row.content,
          row.isRecalled ? [] : attachments,
          Boolean(row.isRecalled),
        ),
        senderId: row.senderId,
        senderName: row.sender?.fullName ?? 'Người dùng Lyora',
        createdAt: row.createdAt.toISOString(),
      });
    }

    return map;
  }

  private async hydrateMessageResponses(
    messages: Message[],
    viewer: RealtimeMessagesActor,
  ): Promise<MessageResponse[]> {
    if (messages.length === 0) return [];

    const missingSenderIds = [
      ...new Set(messages.filter((m) => !m.sender).map((m) => m.senderId)),
    ];
    const extraUsersMap = new Map<string, User>();
    if (missingSenderIds.length > 0) {
      const users = await this.userRepository.find({
        where: { id: In(missingSenderIds) },
        select: ['id', 'fullName', 'avatarUrl', 'role', 'isOnline'],
      });
      for (const u of users) extraUsersMap.set(u.id, u);
    }

    const replyToIds = [
      ...new Set(
        messages
          .filter((m) => !m.isRecalled && Boolean(m.replyToMessageId))
          .map((m) => m.replyToMessageId as string),
      ),
    ];
    const replyTargetMap = new Map<string, Message>();
    if (replyToIds.length > 0) {
      const replyTargets = await this.messageRepository.find({
        where: { id: In(replyToIds), deletedAt: IsNull() },
        relations: ['sender'],
      });
      for (const target of replyTargets) {
        replyTargetMap.set(target.id, target);
      }
    }

    const postIds = [
      ...new Set([
        ...messages
          .filter((m) => m.type === MessageType.POST && m.sharedPostId)
          .map((m) => m.sharedPostId as string),
        ...[...replyTargetMap.values()]
          .filter((t) => t.type === MessageType.POST && t.sharedPostId)
          .map((t) => t.sharedPostId as string),
      ]),
    ];
    const [postPreviewMap, reactionsMap] = await Promise.all([
      this.loadPostPreviewsMap(postIds, viewer),
      this.loadMessageReactionsMap(messages.map((m) => m.id)),
    ]);

    return messages.map((msg) => {
      const senderUser = msg.sender ?? extraUsersMap.get(msg.senderId);
      const sender: MessageSenderSummary = senderUser
        ? toSenderSummary(senderUser)
        : {
            id: msg.senderId,
            fullName: 'Người dùng Lyora',
            avatarUrl: null,
            role: UserRole.CLIENT,
            isOnline: false,
          };

      const conversationId =
        msg.conversationScope === MessageConversationScope.SOCIAL
          ? (msg.socialConversationId ?? '')
          : (msg.supportConversationId ?? '');

      const sharedPost =
        msg.type === MessageType.POST
          ? msg.sharedPostId
            ? (postPreviewMap.get(msg.sharedPostId) ?? {
                id: msg.sharedPostId,
                isUnavailable: true,
              })
            : {
                id: extractPostIdFromLinkInput(msg.sharedPostUrl) ?? '',
                isUnavailable: true,
              }
          : null;

      let replyTo: MessageReplyPreview | null = null;
      if (!msg.isRecalled && msg.replyToMessageId) {
        const target = replyTargetMap.get(msg.replyToMessageId);
        if (target) {
          const targetAttachments = Array.isArray(target.attachments)
            ? target.attachments
            : [];
          const replySharedPost =
            target.type === MessageType.POST
              ? target.sharedPostId
                ? (postPreviewMap.get(target.sharedPostId) ?? {
                    id: target.sharedPostId,
                    isUnavailable: true,
                  })
                : {
                    id: extractPostIdFromLinkInput(target.sharedPostUrl) ?? '',
                    isUnavailable: true,
                  }
              : null;
          replyTo = {
            id: target.id,
            senderId: target.senderId,
            senderName: target.sender?.fullName ?? 'Người dùng Lyora',
            type: target.type,
            content: target.isRecalled
              ? 'Tin nhắn đã được thu hồi'
              : (target.content ?? ''),
            previewText: buildLastMessagePreviewText(
              target.type,
              target.content ?? '',
              target.isRecalled ? [] : targetAttachments,
              Boolean(target.isRecalled),
            ),
            ...(target.isRecalled ? { isRecalled: true } : {}),
            ...(!target.isRecalled && targetAttachments.length > 0
              ? { attachments: targetAttachments.slice(0, 4) }
              : {}),
            ...(!target.isRecalled && replySharedPost
              ? { sharedPost: replySharedPost }
              : {}),
          };
        } else {
          replyTo = {
            id: msg.replyToMessageId,
            senderId: '',
            senderName: 'Người dùng Lyora',
            type: MessageType.TEXT,
            content: '',
            previewText: 'Tin nhắn không còn khả dụng',
            isDeleted: true,
          };
        }
      }

      return {
        id: msg.id,
        scope: msg.conversationScope,
        conversationId,
        senderId: msg.senderId,
        sender,
        type: msg.type,
        content: msg.isRecalled
          ? 'Tin nhắn đã được thu hồi'
          : (msg.content ?? ''),
        attachments: msg.isRecalled
          ? []
          : Array.isArray(msg.attachments)
            ? msg.attachments
            : [],
        sharedPostId: msg.isRecalled ? null : (msg.sharedPostId ?? null),
        sharedPostUrl: msg.isRecalled ? null : (msg.sharedPostUrl ?? null),
        sharedPost: msg.isRecalled ? null : sharedPost,
        replyToMessageId: msg.isRecalled
          ? null
          : (msg.replyToMessageId ?? null),
        replyTo: msg.isRecalled ? null : replyTo,
        reactions: msg.isRecalled
          ? createEmptyMessageReactionSummary()
          : (reactionsMap.get(msg.id) ?? createEmptyMessageReactionSummary()),
        clientMessageId: msg.clientMessageId ?? null,
        isRecalled: Boolean(msg.isRecalled),
        recalledAt: msg.recalledAt ? msg.recalledAt.toISOString() : null,
        createdAt: msg.createdAt.toISOString(),
        updatedAt: msg.updatedAt.toISOString(),
      };
    });
  }

  private async loadPostPreviewsMap(
    postIds: string[],
    viewer: RealtimeMessagesActor,
  ): Promise<Map<string, MessageSharedPostPreview>> {
    const result = new Map<string, MessageSharedPostPreview>();
    const uniqueIds = [...new Set(postIds.filter(Boolean))];
    if (uniqueIds.length === 0) return result;

    const posts = await this.postRepository.find({
      where: { id: In(uniqueIds), deletedAt: IsNull() },
      relations: ['author'],
    });

    const [friendIds, blockedAuthorIds] = await Promise.all([
      isAdminRole(viewer.role)
        ? Promise.resolve(new Set<string>())
        : this.getAcceptedFriendIdSet(viewer.id),
      isAdminRole(viewer.role) || !this.userBlocksService
        ? Promise.resolve(new Set<string>())
        : this.userBlocksService
            .getAllBlockedRelationUserIds(viewer.id)
            .then((ids) => new Set(ids)),
    ]);

    const postsById = new Map(posts.map((p) => [p.id, p]));

    for (const id of uniqueIds) {
      const post = postsById.get(id);
      if (!post) {
        result.set(id, { id, isUnavailable: true });
        continue;
      }

      const canView = this.canViewerAccessPost(
        post,
        viewer,
        friendIds,
        blockedAuthorIds,
      );
      if (!canView) {
        result.set(id, { id, isUnavailable: true });
        continue;
      }

      result.set(id, {
        id: post.id,
        isUnavailable: false,
        content: post.content,
        visibility: post.visibility,
        moderationStatus: post.moderationStatus,
        createdAt: post.createdAt.toISOString(),
        author: post.author
          ? {
              id: post.author.id,
              fullName: post.author.fullName,
              avatarUrl: post.author.avatarUrl ?? null,
            }
          : null,
        media: Array.isArray(post.media) ? post.media : [],
      });
    }

    return result;
  }

  private canViewerAccessPost(
    post: Post,
    viewer: RealtimeMessagesActor,
    friendIds: Set<string>,
    blockedAuthorIds?: Set<string>,
  ): boolean {
    if (isAdminRole(viewer.role)) {
      return true;
    }
    if (post.authorId === viewer.id) {
      return true;
    }
    if (blockedAuthorIds?.has(post.authorId)) {
      return false;
    }
    if (post.moderationStatus !== PostModerationStatus.ACTIVE) {
      return false;
    }
    if (post.visibility === PostVisibility.PUBLIC) {
      return true;
    }
    if (post.visibility === PostVisibility.FRIENDS) {
      return friendIds.has(post.authorId);
    }
    return false;
  }

  async recallMessage(
    user: RealtimeMessagesActor,
    messageId: string,
  ): Promise<{
    scope: MessageConversationScope;
    conversationId: string;
    messageId: string;
    recalledBy: string;
    recalledAt: string;
  }> {
    const message = await this.messageRepository.findOne({
      where: { id: messageId, deletedAt: IsNull() },
      relations: ['sender'],
    });
    if (!message) {
      throw new NotFoundException('Không tìm thấy tin nhắn cần thu hồi');
    }
    const conversationId =
      message.conversationScope === MessageConversationScope.SOCIAL
        ? (message.socialConversationId ?? '')
        : (message.supportConversationId ?? '');
    if (!conversationId) {
      throw new NotFoundException('Không tìm thấy hội thoại chứa tin nhắn');
    }

    const memberIds = await this.assertConversationAccess(
      user,
      message.conversationScope,
      conversationId,
      false,
    );

    if (message.type === MessageType.SYSTEM) {
      throw new BadRequestException('Không thể thu hồi tin nhắn hệ thống');
    }
    if (message.senderId !== user.id) {
      throw new ForbiddenException(
        'Bạn chỉ có thể thu hồi tin nhắn của chính mình',
      );
    }

    const recalledAt = message.recalledAt ?? new Date();
    if (!message.isRecalled) {
      await this.dataSource.transaction(async (manager) => {
        await manager.getRepository(Message).update(
          { id: message.id },
          {
            isRecalled: true,
            recalledAt,
            content: 'Tin nhắn đã được thu hồi',
            attachments: [],
            sharedPostId: null,
            sharedPostUrl: null,
            replyToMessageId: null,
          },
        );
        await manager
          .getRepository(MessageReaction)
          .delete({ messageId: message.id });
      });
    }

    const payload = {
      scope: message.conversationScope,
      conversationId,
      messageId: message.id,
      recalledBy: user.id,
      recalledAt: recalledAt.toISOString(),
    };

    this.realtimeGateway.emitToUsers(memberIds, 'message.recalled', payload);

    const latestMessage = await this.messageRepository.findOne({
      where:
        message.conversationScope === MessageConversationScope.SOCIAL
          ? {
              conversationScope: MessageConversationScope.SOCIAL,
              socialConversationId: conversationId,
              deletedAt: IsNull(),
            }
          : {
              conversationScope: MessageConversationScope.SUPPORT,
              supportConversationId: conversationId,
              deletedAt: IsNull(),
            },
      order: { createdAt: 'DESC', id: 'DESC' },
      relations: ['sender'],
    });
    if (latestMessage && latestMessage.id === message.id) {
      this.realtimeGateway.emitToUsers(memberIds, 'conversation.updated', {
        scope: message.conversationScope,
        conversationId,
        lastMessage: {
          id: message.id,
          type: message.type,
          content: 'Tin nhắn đã được thu hồi',
          previewText: 'Tin nhắn đã được thu hồi',
          senderId: message.senderId,
          senderName: message.sender?.fullName ?? 'Người dùng Lyora',
          createdAt: message.createdAt.toISOString(),
        },
      });
    }

    return payload;
  }

  async recallMessageRealtime(
    user: RealtimeMessagesActor,
    rawPayload: unknown,
  ) {
    if (!rawPayload || typeof rawPayload !== 'object') {
      throw new BadRequestException('Dữ liệu thu hồi tin nhắn không hợp lệ');
    }
    const messageId = (rawPayload as { messageId?: unknown }).messageId;
    if (typeof messageId !== 'string' || !UUID_PATTERN.test(messageId)) {
      throw new BadRequestException('Mã tin nhắn không hợp lệ');
    }
    return this.recallMessage(user, messageId);
  }

  async searchMessages(
    user: RealtimeMessagesActor,
    scope: MessageConversationScope,
    conversationId: string,
    rawQuery: string,
    page = 1,
    limit = 20,
  ) {
    await this.assertConversationAccess(user, scope, conversationId, false);
    const trimmed = (rawQuery ?? '').trim();
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(50, Math.max(1, Number(limit) || 20));
    if (!trimmed) {
      return {
        items: [],
        meta: new PaginationMetaDto(safePage, safeLimit, 0),
      };
    }

    const qb = this.messageRepository
      .createQueryBuilder('m')
      .leftJoinAndSelect('m.sender', 'sender')
      .where('m.deletedAt IS NULL')
      .andWhere('m.isRecalled = false')
      .andWhere('m.conversationScope = :scope', { scope })
      .andWhere('m.type != :systemType', { systemType: MessageType.SYSTEM })
      .andWhere('m.content ILIKE :pattern', { pattern: `%${trimmed}%` });

    if (scope === MessageConversationScope.SOCIAL) {
      qb.andWhere('m.socialConversationId = :conversationId', {
        conversationId,
      });
    } else {
      qb.andWhere('m.supportConversationId = :conversationId', {
        conversationId,
      });
    }

    const [rows, total] = await qb
      .orderBy('m.createdAt', 'DESC')
      .addOrderBy('m.id', 'DESC')
      .skip((safePage - 1) * safeLimit)
      .take(safeLimit)
      .getManyAndCount();

    const items = await this.hydrateMessageResponses(rows, user);
    return {
      items,
      meta: new PaginationMetaDto(safePage, safeLimit, total),
    };
  }

  private async getAcceptedFriendIdSet(userId: string): Promise<Set<string>> {
    const friendships = await this.friendshipRepository.find({
      where: [
        { userId, status: FriendshipStatus.ACCEPTED, deletedAt: IsNull() },
        {
          friendId: userId,
          status: FriendshipStatus.ACCEPTED,
          deletedAt: IsNull(),
        },
      ],
      select: ['userId', 'friendId'],
    });

    const set = new Set<string>();
    for (const f of friendships) {
      set.add(f.userId === userId ? f.friendId : f.userId);
    }
    return set;
  }
}
