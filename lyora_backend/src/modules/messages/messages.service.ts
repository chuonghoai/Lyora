import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Brackets, DataSource, In, IsNull, Repository } from 'typeorm';
import { PaginationMetaDto } from '../../common/dto/api-response.dto';
import { UserRole } from '../../common/enums/role.enum';
import { ConversationMember } from '../conversations/entities/conversation-member.entity';
import { Conversation } from '../conversations/entities/conversation.entity';
import { Friendship } from '../friends/entities/friendship.entity';
import { FriendshipStatus } from '../friends/enums/friendship-status.enum';
import { Post } from '../posts/entities/post.entity';
import {
  PostModerationStatus,
  PostVisibility,
} from '../posts/enums/post.enums';
import { CloudinaryService } from '../posts/services/cloudinary.service';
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
import { SendMessageDto } from './dto/send-message.dto';
import { Message } from './entities/message.entity';
import { MessageConversationScope, MessageType } from './enums/message.enums';
import type {
  ChatConversationTypeTag,
  ConversationMediaItemResponse,
  LastMessageSummary,
  MessageAttachment,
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

export const MAX_MESSAGE_UPLOAD_FILES = 8;
export const MAX_MESSAGE_UPLOAD_FILE_SIZE = 25 * 1024 * 1024; // 25MB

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
]);

export function normalizeMessageMimeType(mimetype: string): string {
  return mimetype.split(';')[0].trim().toLowerCase();
}

export function isAllowedMessageMimeType(mimetype: string): boolean {
  return ALLOWED_MESSAGE_MIME_TYPES.has(normalizeMessageMimeType(mimetype));
}

function resolveAttachmentMediaType(
  mimetype: string,
): 'IMAGE' | 'VIDEO' | 'AUDIO' {
  if (mimetype.startsWith('image/')) return 'IMAGE';
  if (mimetype.startsWith('audio/')) return 'AUDIO';
  return 'VIDEO';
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
): string {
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
  if (type === MessageType.POST) {
    return 'Đã chia sẻ một bài viết';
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

      const conversation = await this.conversationRepository.findOne({
        where: { id: conversationId, deletedAt: IsNull() },
      });
      if (!conversation) {
        throw new NotFoundException('Không tìm thấy cuộc hội thoại');
      }

      const members = await this.conversationMemberRepository.find({
        where: { conversationId, deletedAt: IsNull() },
        select: ['userId'],
      });
      const memberIds = members.map((m) => m.userId);
      if (!memberIds.includes(user.id)) {
        throw new ForbiddenException(
          'Bạn không phải thành viên của cuộc hội thoại này',
        );
      }
      return {
        memberIds,
        conversationType: conversation.type as
          ChatConversationTypeTag | undefined,
      };
    }

    // SUPPORT scope (Cả CLIENT và ADMIN đều có thể tham gia nếu là thành viên active)
    const supportConversation =
      await this.supportConversationRepository.findOne({
        where: { id: conversationId, deletedAt: IsNull() },
      });
    if (!supportConversation) {
      throw new NotFoundException('Không tìm thấy hội thoại hỗ trợ');
    }

    const activeMembers = await this.supportMemberRepository.find({
      where: { conversationId, isActive: true, deletedAt: IsNull() },
      select: ['userId'],
    });
    const activeMemberIds = activeMembers.map((m) => m.userId);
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

      if (supportConversation.type === SupportConversationType.SUPPORT) {
        const activeRequestsCount = await this.supportRequestRepository.count({
          where: {
            conversationId,
            status: In([
              SupportRequestStatus.PENDING,
              SupportRequestStatus.IN_PROGRESS,
            ]),
            deletedAt: IsNull(),
          },
        });
        if (activeRequestsCount === 0) {
          throw new ForbiddenException(
            'Tất cả yêu cầu hỗ trợ liên quan đã được xử lý xong. Hội thoại bị khóa gửi tin nhắn mới và chỉ cho phép xem lại lịch sử.',
          );
        }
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
    await this.assertConversationAccess(user, scope, conversationId, false);
    const readAt = new Date();

    if (scope === MessageConversationScope.SOCIAL) {
      if (typeof this.conversationMemberRepository.update === 'function') {
        await this.conversationMemberRepository.update(
          { conversationId, userId: user.id },
          { lastReadAt: readAt },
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

    const qb = this.messageRepository
      .createQueryBuilder('m')
      .leftJoinAndSelect('m.sender', 'sender')
      .where('m.deletedAt IS NULL')
      .andWhere('m.conversationScope = :scope', { scope })
      .andWhere('m.type IN (:...mediaTypes)', {
        mediaTypes: [
          MessageType.IMAGE,
          MessageType.VIDEO,
          MessageType.AUDIO,
          MessageType.POST,
        ],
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

    const rows = await qb
      .orderBy('m.createdAt', 'DESC')
      .addOrderBy('m.id', 'DESC')
      .getMany();

    const postIds = rows
      .filter((r) => r.type === MessageType.POST && r.sharedPostId)
      .map((r) => r.sharedPostId as string);
    const postPreviewMap = await this.loadPostPreviewsMap(postIds, user);

    const flattened: ConversationMediaItemResponse[] = [];
    const counts = { all: 0, image: 0, video: 0, audio: 0, post: 0 };

    for (const row of rows) {
      const senderName = row.sender?.fullName ?? 'Người dùng Lyora';
      const senderAvatarUrl = row.sender?.avatarUrl ?? null;
      const createdAt = row.createdAt.toISOString();

      if (row.type === MessageType.POST) {
        const preview = row.sharedPostId
          ? (postPreviewMap.get(row.sharedPostId) ?? {
              id: row.sharedPostId,
              isUnavailable: true,
            })
          : null;
        counts.all += 1;
        counts.post += 1;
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
          sharedPost: preview,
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
        counts.all += 1;
        if (att.type === 'IMAGE') counts.image += 1;
        else if (att.type === 'VIDEO') counts.video += 1;
        else if (att.type === 'AUDIO') counts.audio += 1;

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

    const start = (page - 1) * limit;
    const pagedItems = filtered.slice(start, start + limit);

    return {
      items: pagedItems,
      counts,
      meta: new PaginationMetaDto(page, limit, filtered.length),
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

  async uploadMessageMedia(
    files: Express.Multer.File[],
  ): Promise<MessageAttachment[]> {
    if (!files || files.length === 0) {
      throw new BadRequestException('Vui lòng chọn ít nhất một tệp để tải lên');
    }
    if (files.length > MAX_MESSAGE_UPLOAD_FILES) {
      throw new BadRequestException(
        `Mỗi lần chỉ được tải lên tối đa ${MAX_MESSAGE_UPLOAD_FILES} tệp`,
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

    const { memberIds, conversationType } =
      await this.resolveConversationAccess(
        user,
        dto.scope,
        dto.conversationId,
        true,
      );

    const trimmedClientMsgId = dto.clientMessageId?.trim() || null;
    if (trimmedClientMsgId) {
      const existing = await this.messageRepository.findOne({
        where: {
          senderId: user.id,
          clientMessageId: trimmedClientMsgId,
          deletedAt: IsNull(),
        },
        relations: ['sender'],
      });
      if (existing) {
        const existingConvId =
          existing.conversationScope === MessageConversationScope.SOCIAL
            ? existing.socialConversationId
            : existing.supportConversationId;
        if (
          existing.conversationScope === dto.scope &&
          existingConvId === dto.conversationId
        ) {
          const [hydrated] = await this.hydrateMessageResponses(
            [existing],
            user,
          );
          return hydrated;
        }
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

    if (dto.type === MessageType.TEXT) {
      if (trimmedContent.length === 0) {
        throw new BadRequestException('Nội dung tin nhắn không được để trống');
      }
    } else if (
      dto.type === MessageType.IMAGE ||
      dto.type === MessageType.VIDEO ||
      dto.type === MessageType.AUDIO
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
      const replyTarget = await this.messageRepository.findOne({
        where: { id: dto.replyToMessageId, deletedAt: IsNull() },
      });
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

    if (dto.scope === MessageConversationScope.SOCIAL) {
      if (typeof this.conversationMemberRepository.update === 'function') {
        await this.conversationMemberRepository.update(
          { conversationId: dto.conversationId, userId: user.id },
          { lastReadAt: savedMessage.createdAt },
        );
      }
    } else if (typeof this.supportMemberRepository.update === 'function') {
      await this.supportMemberRepository.update(
        { conversationId: dto.conversationId, userId: user.id, isActive: true },
        { lastReadAt: savedMessage.createdAt },
      );
    }

    const loaded = await this.messageRepository.findOne({
      where: { id: savedMessage.id },
      relations: ['sender'],
    });
    const [hydrated] = await this.hydrateMessageResponses(
      [loaded ?? savedMessage],
      user,
    );
    const response: MessageResponse = {
      ...hydrated,
      ...(conversationType ? { conversationType } : {}),
    };

    // Phát tin nhắn realtime tới toàn bộ thành viên trong hội thoại
    this.realtimeGateway.emitToUsers(memberIds, 'message.created', response);

    return response;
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

    const memberIds = await this.assertConversationAccess(
      user,
      candidate.scope,
      candidate.conversationId,
      true,
    );

    const recipients = memberIds.filter((id) => id !== user.id);
    if (recipients.length === 0) return;

    const sender = await this.userRepository.findOne({
      where: { id: user.id },
      select: ['id', 'fullName', 'avatarUrl'],
    });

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

    const rows = await this.messageRepository
      .createQueryBuilder('m')
      .leftJoinAndSelect('m.sender', 'sender')
      .where('m.deletedAt IS NULL')
      .andWhere('m.conversationScope = :scope', { scope })
      .andWhere(`${col} IN (:...conversationIds)`, { conversationIds })
      .orderBy('m.createdAt', 'DESC')
      .addOrderBy('m.id', 'DESC')
      .getMany();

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
        content: row.content,
        previewText: buildLastMessagePreviewText(
          row.type,
          row.content,
          attachments,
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
          .filter((m) => Boolean(m.replyToMessageId))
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
    const postPreviewMap = await this.loadPostPreviewsMap(postIds, viewer);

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
        msg.type === MessageType.POST && msg.sharedPostId
          ? (postPreviewMap.get(msg.sharedPostId) ?? {
              id: msg.sharedPostId,
              isUnavailable: true,
            })
          : null;

      let replyTo: MessageReplyPreview | null = null;
      if (msg.replyToMessageId) {
        const target = replyTargetMap.get(msg.replyToMessageId);
        if (target) {
          const targetAttachments = Array.isArray(target.attachments)
            ? target.attachments
            : [];
          const replySharedPost =
            target.type === MessageType.POST && target.sharedPostId
              ? (postPreviewMap.get(target.sharedPostId) ?? {
                  id: target.sharedPostId,
                  isUnavailable: true,
                })
              : null;
          replyTo = {
            id: target.id,
            senderId: target.senderId,
            senderName: target.sender?.fullName ?? 'Người dùng Lyora',
            type: target.type,
            content: target.content ?? '',
            previewText: buildLastMessagePreviewText(
              target.type,
              target.content ?? '',
              targetAttachments,
            ),
            ...(targetAttachments.length > 0
              ? { attachments: targetAttachments.slice(0, 4) }
              : {}),
            ...(replySharedPost ? { sharedPost: replySharedPost } : {}),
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
        content: msg.content ?? '',
        attachments: Array.isArray(msg.attachments) ? msg.attachments : [],
        sharedPostId: msg.sharedPostId ?? null,
        sharedPostUrl: msg.sharedPostUrl ?? null,
        sharedPost,
        replyToMessageId: msg.replyToMessageId ?? null,
        replyTo,
        clientMessageId: msg.clientMessageId ?? null,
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

    const friendIds =
      viewer.role === UserRole.ADMIN
        ? new Set<string>()
        : await this.getAcceptedFriendIdSet(viewer.id);

    const postsById = new Map(posts.map((p) => [p.id, p]));

    for (const id of uniqueIds) {
      const post = postsById.get(id);
      if (!post) {
        result.set(id, { id, isUnavailable: true });
        continue;
      }

      const canView = this.canViewerAccessPost(post, viewer, friendIds);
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
  ): boolean {
    if (viewer.role === UserRole.ADMIN) {
      return true;
    }
    if (post.authorId === viewer.id) {
      return true;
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
