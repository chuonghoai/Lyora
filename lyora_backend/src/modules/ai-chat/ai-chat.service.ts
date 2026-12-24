import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { randomUUID } from 'node:crypto';
import { Brackets, DataSource, In, IsNull, Repository } from 'typeorm';
import { PaginationMetaDto } from '../../common/dto/api-response.dto';
import { isAdminRole, UserRole } from '../../common/enums/role.enum';
import { AiService } from '../ai/ai.service';
import {
  AiActorRole,
  AiFeatureType,
  AiUsageStatus,
} from '../ai/enums/ai-telemetry.enums';
import type {
  AiChatTurn,
  AiTokenUsage,
} from '../ai/interfaces/ai-provider.interface';
import { AiRuntimeConfigService } from '../ai/services/ai-runtime-config.service';
import { AiUsageRecorderService } from '../ai/services/ai-usage-recorder.service';
import type {
  MessageAttachment,
  MessageSharedPostPreview,
} from '../messages/interfaces/message.interface';
import {
  extractPostIdFromLinkInput,
  MessagesService,
} from '../messages/messages.service';
import {
  type RealtimeAiChatService,
  type RealtimeMessagesActor,
} from '../realtime/realtime.constants';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import {
  type AiMediaFilterType,
  GetAiMediaQueryDto,
} from './dto/get-ai-media-query.dto';
import { GetAiMessagesQueryDto } from './dto/get-ai-messages-query.dto';
import {
  MAX_AI_CHAT_IMAGES_PER_MESSAGE,
  SendAiChatMessageDto,
} from './dto/send-ai-chat-message.dto';
import { AiConversation } from './entities/ai-conversation.entity';
import { AiMessage } from './entities/ai-message.entity';
import {
  AiMessageSenderRole,
  AiMessageStatus,
  AiMessageType,
} from './enums/ai-chat.enums';
import {
  type AiChatLastMessageSummary,
  type AiChatMessageResponse,
  type AiChatReplyPreview,
  type AiChatRetryAckResponse,
  type AiChatSendAckResponse,
  type AiChatStreamDeltaPayload,
  type AiChatStreamEndPayload,
  type AiChatStreamErrorPayload,
  type AiChatStreamStartPayload,
  type AiConversationSummaryResponse,
  type AiMediaItemResponse,
  LYORA_AI_ASSISTANT_ID,
  LYORA_AI_ASSISTANT_NAME,
  type PaginatedAiMediaResponse,
  type PaginatedAiMessagesResponse,
} from './interfaces/ai-chat.interface';
import {
  buildAiChatSystemInstruction,
  buildAiChatUserTurnText,
  getQuickPromptsByRole,
} from './knowledge/ai-chat-prompt.builder';
import { AiKnowledgeRetriever } from './knowledge/ai-knowledge.retriever';
import { AI_CHAT_SAFETY_REFUSAL_MESSAGE } from './knowledge/lyora-policy.kb';
import { AiMediaFetcherService } from './services/ai-media-fetcher.service';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_HISTORY_CHAR_BUDGET = 12_000;
const DELTA_FLUSH_INTERVAL_MS = 50;
const DELTA_FLUSH_MIN_CHARS = 48;

interface ActiveAiStream {
  streamId: string;
  conversationId: string;
  userMessageId: string;
  abortController: AbortController;
  stoppedByUser: boolean;
}

interface DatabaseError {
  code?: string;
  constraint?: string;
  detail?: string;
}

function isDatabaseError(err: unknown): err is DatabaseError {
  return typeof err === 'object' && err !== null;
}

export function buildAiLastMessagePreview(
  type: AiMessageType,
  content: string,
  attachments: MessageAttachment[],
): string {
  const trimmed = content.trim();
  if (type === AiMessageType.TEXT) {
    return trimmed.length > 100 ? `${trimmed.slice(0, 97)}...` : trimmed;
  }
  if (type === AiMessageType.IMAGE) {
    if (trimmed) {
      return trimmed.length > 100 ? `${trimmed.slice(0, 97)}...` : trimmed;
    }
    return attachments.length > 1
      ? `Đã gửi ${attachments.length} hình ảnh`
      : 'Đã gửi một hình ảnh';
  }
  if (type === AiMessageType.AUDIO) {
    return 'Đã gửi một tin nhắn thoại';
  }
  if (type === AiMessageType.POST) {
    return trimmed
      ? trimmed.length > 100
        ? `${trimmed.slice(0, 97)}...`
        : trimmed
      : 'Đã chia sẻ một bài viết';
  }
  return trimmed;
}

function getAssistantRoleLabel(role: UserRole): string {
  return isAdminRole(role) ? 'Trợ lý Quản trị' : 'Trợ lý Lyora';
}

@Injectable()
export class AiChatService implements RealtimeAiChatService, OnModuleDestroy {
  private readonly logger = new Logger(AiChatService.name);
  private readonly activeStreams = new Map<string, ActiveAiStream>();

  constructor(
    @InjectRepository(AiConversation)
    private readonly aiConversationRepository: Repository<AiConversation>,
    @InjectRepository(AiMessage)
    private readonly aiMessageRepository: Repository<AiMessage>,
    private readonly aiService: AiService,
    private readonly knowledgeRetriever: AiKnowledgeRetriever,
    private readonly mediaFetcherService: AiMediaFetcherService,
    private readonly messagesService: MessagesService,
    private readonly realtimeGateway: RealtimeGateway,
    private readonly configService: ConfigService,
    private readonly dataSource: DataSource,
    @Optional()
    private readonly aiRuntimeConfigService?: AiRuntimeConfigService,
    @Optional()
    private readonly aiUsageRecorderService?: AiUsageRecorderService,
  ) {}

  private async isAiChatEnabled(): Promise<boolean> {
    if (!this.aiRuntimeConfigService) {
      return true;
    }
    const settings = await this.aiRuntimeConfigService.getEffectiveSettings();
    return settings.aiChatEnabled;
  }

  onModuleDestroy(): void {
    for (const active of this.activeStreams.values()) {
      active.stoppedByUser = true;
      active.abortController.abort();
    }
    this.activeStreams.clear();
  }

  async getOrCreateConversation(
    user: RealtimeMessagesActor,
  ): Promise<AiConversationSummaryResponse> {
    const conversation = await this.ensureConversation(user.id);
    const lastRow = await this.aiMessageRepository.findOne({
      where: {
        aiConversationId: conversation.id,
        deletedAt: IsNull(),
      },
      order: { createdAt: 'DESC', id: 'DESC' },
    });

    const lastMessage: AiChatLastMessageSummary | null = lastRow
      ? {
          id: lastRow.id,
          senderRole: lastRow.senderRole,
          type: lastRow.type,
          content: lastRow.content ?? '',
          previewText: buildAiLastMessagePreview(
            lastRow.type,
            lastRow.content ?? '',
            Array.isArray(lastRow.attachments) ? lastRow.attachments : [],
          ),
          status: lastRow.status,
          createdAt: lastRow.createdAt.toISOString(),
        }
      : null;

    const chatEnabled = await this.isAiChatEnabled();

    return {
      id: conversation.id,
      assistantId: LYORA_AI_ASSISTANT_ID,
      assistantName: LYORA_AI_ASSISTANT_NAME,
      assistantRoleLabel: getAssistantRoleLabel(user.role),
      userRole: user.role,
      isAiAvailable: this.aiService.isAvailable && chatEnabled,
      quickPrompts: getQuickPromptsByRole(user.role),
      lastMessage,
      createdAt: conversation.createdAt.toISOString(),
      updatedAt: conversation.updatedAt.toISOString(),
    };
  }

  async markConversationRead(
    user: RealtimeMessagesActor,
  ): Promise<{ conversationId: string; readAt: string }> {
    const conversation = await this.ensureConversation(user.id);
    const readAt = new Date();
    await this.aiConversationRepository.update(
      { id: conversation.id },
      { lastReadAt: readAt },
    );
    return {
      conversationId: conversation.id,
      readAt: readAt.toISOString(),
    };
  }

  async getMessages(
    user: RealtimeMessagesActor,
    query: GetAiMessagesQueryDto,
  ): Promise<PaginatedAiMessagesResponse> {
    const conversation = await this.ensureConversation(user.id);
    const limit = Math.min(100, Math.max(1, query.limit ?? 30));

    const qb = this.aiMessageRepository
      .createQueryBuilder('m')
      .where('m.deletedAt IS NULL')
      .andWhere('m.aiConversationId = :conversationId', {
        conversationId: conversation.id,
      });

    if (query.beforeId) {
      const anchor = await this.aiMessageRepository.findOne({
        where: {
          id: query.beforeId,
          aiConversationId: conversation.id,
          deletedAt: IsNull(),
        },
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

    const items = await this.hydrateAiMessages(chronologicalRows, user);
    const nextBeforeId =
      hasMore && chronologicalRows.length > 0 ? chronologicalRows[0].id : null;

    return {
      items,
      hasMore,
      nextBeforeId,
    };
  }

  async getMedia(
    user: RealtimeMessagesActor,
    query: GetAiMediaQueryDto,
  ): Promise<PaginatedAiMediaResponse> {
    const conversation = await this.ensureConversation(user.id);
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 24));
    const filterType: AiMediaFilterType = query.type ?? 'ALL';
    const allMediaTypes = [
      AiMessageType.IMAGE,
      AiMessageType.AUDIO,
      AiMessageType.POST,
    ];

    const rows = await this.aiMessageRepository
      .createQueryBuilder('m')
      .where('m.deletedAt IS NULL')
      .andWhere('m.aiConversationId = :conversationId', {
        conversationId: conversation.id,
      })
      .andWhere('m.type IN (:...allMediaTypes)', { allMediaTypes })
      .orderBy('m.createdAt', 'DESC')
      .addOrderBy('m.id', 'DESC')
      .getMany();

    const counts = { all: 0, image: 0, audio: 0, post: 0 };
    const flattened: AiMediaItemResponse[] = [];

    for (const row of rows) {
      const createdAt = row.createdAt.toISOString();

      if (row.type === AiMessageType.POST) {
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
          sharedPost: row.sharedPostId
            ? { id: row.sharedPostId, isUnavailable: true }
            : {
                id: extractPostIdFromLinkInput(row.sharedPostUrl) ?? '',
                isUnavailable: true,
              },
          createdAt,
          senderRole: row.senderRole,
        });
        continue;
      }

      const attachments = Array.isArray(row.attachments) ? row.attachments : [];
      for (let i = 0; i < attachments.length; i += 1) {
        const att = attachments[i];
        if (att.type !== 'IMAGE' && att.type !== 'AUDIO') continue;
        counts.all += 1;
        if (att.type === 'IMAGE') counts.image += 1;
        if (att.type === 'AUDIO') counts.audio += 1;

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
          senderRole: row.senderRole,
        });
      }
    }

    const filtered =
      filterType === 'ALL'
        ? flattened
        : flattened.filter((item) => item.type === filterType);

    const start = (page - 1) * limit;
    const pagedItems = filtered.slice(start, start + limit);

    const pagedPostIds = pagedItems
      .filter((item) => item.type === 'POST' && item.sharedPost?.id)
      .map((item) => item.sharedPost!.id);

    if (pagedPostIds.length > 0) {
      const postPreviewMap = await this.messagesService.resolvePostPreviewsMap(
        user,
        pagedPostIds,
      );
      for (const item of pagedItems) {
        if (item.type === 'POST' && item.sharedPost?.id) {
          item.sharedPost = postPreviewMap.get(item.sharedPost.id) ?? {
            id: item.sharedPost.id,
            isUnavailable: true,
          };
        }
      }
    }

    return {
      items: pagedItems,
      counts,
      meta: new PaginationMetaDto(page, limit, filtered.length),
    };
  }

  async clearHistory(
    user: RealtimeMessagesActor,
  ): Promise<{ conversationId: string; cleared: boolean }> {
    const active = this.activeStreams.get(user.id);
    if (active) {
      active.stoppedByUser = true;
      active.abortController.abort();
      this.activeStreams.delete(user.id);
    }

    const conversation = await this.ensureConversation(user.id);
    await this.aiMessageRepository
      .createQueryBuilder()
      .softDelete()
      .from(AiMessage)
      .where('ai_conversation_id = :conversationId AND "deletedAt" IS NULL', {
        conversationId: conversation.id,
      })
      .execute();

    return {
      conversationId: conversation.id,
      cleared: true,
    };
  }

  async sendMessageRealtime(
    user: RealtimeMessagesActor,
    rawPayload: unknown,
  ): Promise<AiChatSendAckResponse> {
    if (!this.aiService.isAvailable) {
      throw new ServiceUnavailableException(
        'Trợ lý Lyora AI hiện chưa khả dụng. Vui lòng thử lại sau.',
      );
    }

    if (!(await this.isAiChatEnabled())) {
      throw new ServiceUnavailableException(
        'Trợ lý Lyora AI hiện đang tạm dừng theo cấu hình hệ thống.',
      );
    }

    if (this.activeStreams.has(user.id)) {
      throw new BadRequestException(
        'Lyora AI đang phản hồi câu hỏi trước đó. Vui lòng đợi xong hoặc nhấn Dừng tạo.',
      );
    }

    const dto = plainToInstance(SendAiChatMessageDto, rawPayload);
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: false,
    });
    if (errors.length > 0) {
      const firstConstraints = errors[0].constraints;
      const firstMessage = firstConstraints
        ? Object.values(firstConstraints)[0]
        : 'Dữ liệu tin nhắn gửi Lyora AI không hợp lệ';
      throw new BadRequestException(firstMessage);
    }

    const conversation = await this.ensureConversation(user.id);
    const trimmedClientMsgId = dto.clientMessageId?.trim() || null;

    if (trimmedClientMsgId) {
      const existing = await this.aiMessageRepository.findOne({
        where: {
          aiConversationId: conversation.id,
          clientMessageId: trimmedClientMsgId,
          deletedAt: IsNull(),
        },
      });
      if (existing) {
        const [hydratedExisting] = await this.hydrateAiMessages(
          [existing],
          user,
        );
        return {
          conversationId: conversation.id,
          userMessage: hydratedExisting,
          streamId: '',
        };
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
    let resolvedPostPreview: MessageSharedPostPreview | null = null;

    if (dto.type === AiMessageType.TEXT) {
      if (trimmedContent.length === 0) {
        throw new BadRequestException('Nội dung câu hỏi không được để trống');
      }
    } else if (dto.type === AiMessageType.IMAGE) {
      if (
        attachments.length === 0 ||
        attachments.length > MAX_AI_CHAT_IMAGES_PER_MESSAGE
      ) {
        throw new BadRequestException(
          `Vui lòng đính kèm từ 1 đến ${MAX_AI_CHAT_IMAGES_PER_MESSAGE} hình ảnh hợp lệ`,
        );
      }
      if (attachments.some((att) => att.type !== 'IMAGE')) {
        throw new BadRequestException(
          'Loại tệp đính kèm không khớp với tin nhắn hình ảnh',
        );
      }
      if (
        attachments.some(
          (att) => !this.mediaFetcherService.isAllowedCloudinaryUrl(att.url),
        )
      ) {
        throw new BadRequestException(
          'Đường dẫn hình ảnh đính kèm không hợp lệ hoặc không thuộc hệ thống lưu trữ của Lyora',
        );
      }
    } else if (dto.type === AiMessageType.AUDIO) {
      if (attachments.length !== 1 || attachments[0].type !== 'AUDIO') {
        throw new BadRequestException(
          'Tin nhắn thoại gửi Lyora AI cần đúng 1 bản ghi âm hợp lệ',
        );
      }
      if (
        !this.mediaFetcherService.isAllowedCloudinaryUrl(attachments[0].url)
      ) {
        throw new BadRequestException(
          'Đường dẫn tin nhắn thoại không hợp lệ hoặc không thuộc hệ thống lưu trữ của Lyora',
        );
      }
    } else if (dto.type === AiMessageType.POST) {
      const candidatePostId =
        dto.sharedPostId ?? extractPostIdFromLinkInput(resolvedPostUrl);
      if (!candidatePostId || !UUID_PATTERN.test(candidatePostId)) {
        throw new BadRequestException(
          'Đường dẫn hoặc mã bài viết chia sẻ không hợp lệ',
        );
      }
      // Kiểm tra chặt quyền xem bài viết theo đúng user.id & user.role từ JWT
      resolvedPostPreview = await this.messagesService.resolvePostPreview(
        user,
        candidatePostId,
      );
      resolvedPostId = candidatePostId;
      resolvedPostUrl = `/post/${candidatePostId}`;
    }

    let resolvedReplyToMessage: AiMessage | null = null;
    if (dto.replyToMessageId) {
      const target = await this.aiMessageRepository.findOne({
        where: {
          id: dto.replyToMessageId,
          aiConversationId: conversation.id,
          deletedAt: IsNull(),
        },
      });
      if (!target) {
        throw new BadRequestException(
          'Tin nhắn được trả lời không thuộc kênh Lyora AI của bạn',
        );
      }
      resolvedReplyToMessage = target;
    }

    const savedUserMsg = await this.dataSource.transaction(async (manager) => {
      const msgRepo = manager.getRepository(AiMessage);
      const created = msgRepo.create({
        aiConversationId: conversation.id,
        senderRole: AiMessageSenderRole.USER,
        type: dto.type,
        content: trimmedContent,
        attachments,
        sharedPostId: resolvedPostId,
        sharedPostUrl: resolvedPostUrl,
        replyToMessageId: resolvedReplyToMessage?.id ?? null,
        clientMessageId: trimmedClientMsgId,
        status: AiMessageStatus.COMPLETED,
        modelName: null,
        latencyMs: null,
      });
      const persisted = await msgRepo.save(created);
      await manager
        .getRepository(AiConversation)
        .update(
          { id: conversation.id },
          { updatedAt: new Date(), lastReadAt: persisted.createdAt },
        );
      return persisted;
    });

    const [hydratedUserMsg] = await this.hydrateAiMessages(
      [savedUserMsg],
      user,
    );

    // Đồng bộ tin nhắn user giữa nhiều tab của cùng 1 tài khoản
    this.realtimeGateway.emitToUser(
      user.id,
      'ai.chat.message.created',
      hydratedUserMsg,
    );

    const streamId = randomUUID();
    this.launchAssistantStream({
      user,
      conversationId: conversation.id,
      userMessage: savedUserMsg,
      replyToMessage: resolvedReplyToMessage,
      preloadedPostPreview: resolvedPostPreview,
      streamId,
    });

    return {
      conversationId: conversation.id,
      userMessage: hydratedUserMsg,
      streamId,
    };
  }

  stopActiveStream(
    user: RealtimeMessagesActor,
    rawPayload: unknown,
  ): Promise<{ stopped: boolean }> {
    const active = this.activeStreams.get(user.id);
    if (!active) {
      return Promise.resolve({ stopped: false });
    }

    const candidateStreamId =
      rawPayload &&
      typeof rawPayload === 'object' &&
      'streamId' in rawPayload &&
      typeof (rawPayload as { streamId?: unknown }).streamId === 'string'
        ? (rawPayload as { streamId: string }).streamId.trim()
        : '';

    if (candidateStreamId && candidateStreamId !== active.streamId) {
      return Promise.resolve({ stopped: false });
    }

    active.stoppedByUser = true;
    active.abortController.abort();
    return Promise.resolve({ stopped: true });
  }

  async retryFromUserMessage(
    user: RealtimeMessagesActor,
    rawPayload: unknown,
  ): Promise<AiChatRetryAckResponse> {
    if (!this.aiService.isAvailable) {
      throw new ServiceUnavailableException(
        'Trợ lý Lyora AI hiện chưa khả dụng. Vui lòng thử lại sau.',
      );
    }

    if (!(await this.isAiChatEnabled())) {
      throw new ServiceUnavailableException(
        'Trợ lý Lyora AI hiện đang tạm dừng theo cấu hình hệ thống.',
      );
    }
    if (this.activeStreams.has(user.id)) {
      throw new BadRequestException(
        'Lyora AI đang phản hồi câu hỏi trước đó. Vui lòng đợi xong hoặc nhấn Dừng tạo.',
      );
    }

    const userMessageId =
      rawPayload &&
      typeof rawPayload === 'object' &&
      'userMessageId' in rawPayload &&
      typeof (rawPayload as { userMessageId?: unknown }).userMessageId ===
        'string'
        ? (rawPayload as { userMessageId: string }).userMessageId.trim()
        : '';

    if (!UUID_PATTERN.test(userMessageId)) {
      throw new BadRequestException('Mã tin nhắn cần thử lại không hợp lệ');
    }

    const conversation = await this.ensureConversation(user.id);
    const userMessage = await this.aiMessageRepository.findOne({
      where: {
        id: userMessageId,
        aiConversationId: conversation.id,
        senderRole: AiMessageSenderRole.USER,
        deletedAt: IsNull(),
      },
    });
    if (!userMessage) {
      throw new NotFoundException('Không tìm thấy tin nhắn cần thử lại');
    }

    let replyToMessage: AiMessage | null = null;
    if (userMessage.replyToMessageId) {
      replyToMessage = await this.aiMessageRepository.findOne({
        where: {
          id: userMessage.replyToMessageId,
          aiConversationId: conversation.id,
          deletedAt: IsNull(),
        },
      });
    }

    let preloadedPostPreview: MessageSharedPostPreview | null = null;
    if (userMessage.type === AiMessageType.POST) {
      if (userMessage.sharedPostId) {
        const previewMap = await this.messagesService.resolvePostPreviewsMap(
          user,
          [userMessage.sharedPostId],
        );
        preloadedPostPreview = previewMap.get(userMessage.sharedPostId) ?? {
          id: userMessage.sharedPostId,
          isUnavailable: true,
        };
      } else {
        preloadedPostPreview = {
          id: extractPostIdFromLinkInput(userMessage.sharedPostUrl) ?? '',
          isUnavailable: true,
        };
      }
    }

    const streamId = randomUUID();
    this.launchAssistantStream({
      user,
      conversationId: conversation.id,
      userMessage,
      replyToMessage,
      preloadedPostPreview,
      streamId,
    });

    return {
      conversationId: conversation.id,
      streamId,
    };
  }

  private launchAssistantStream(params: {
    user: RealtimeMessagesActor;
    conversationId: string;
    userMessage: AiMessage;
    replyToMessage: AiMessage | null;
    preloadedPostPreview: MessageSharedPostPreview | null;
    streamId: string;
  }): void {
    const abortController = new AbortController();
    const activeStream: ActiveAiStream = {
      streamId: params.streamId,
      conversationId: params.conversationId,
      userMessageId: params.userMessage.id,
      abortController,
      stoppedByUser: false,
    };
    this.activeStreams.set(params.user.id, activeStream);

    void this.runAssistantStream(params, activeStream);
  }

  private async runAssistantStream(
    params: {
      user: RealtimeMessagesActor;
      conversationId: string;
      userMessage: AiMessage;
      replyToMessage: AiMessage | null;
      preloadedPostPreview: MessageSharedPostPreview | null;
      streamId: string;
    },
    activeStream: ActiveAiStream,
  ): Promise<void> {
    const { user, conversationId, userMessage, replyToMessage, streamId } =
      params;
    const startedAt = Date.now();

    const startPayload: AiChatStreamStartPayload = {
      conversationId,
      streamId,
      userMessageId: userMessage.id,
      createdAt: new Date().toISOString(),
    };
    this.realtimeGateway.emitToUser(
      user.id,
      'ai.chat.stream.start',
      startPayload,
    );

    let accumulatedText = '';
    let pendingDelta = '';
    let seq = 0;
    let resolvedModelName: string | null = null;
    let resolvedUsage: AiTokenUsage | undefined;
    let blockedBySafety = false;
    let flushTimer: NodeJS.Timeout | null = null;
    const actorRole = isAdminRole(user.role)
      ? AiActorRole.ADMIN
      : AiActorRole.CLIENT;
    const hasMedia =
      userMessage.type === AiMessageType.IMAGE ||
      userMessage.type === AiMessageType.AUDIO ||
      (Array.isArray(userMessage.attachments) &&
        userMessage.attachments.length > 0);
    const primaryModelName = this.aiService.modelName || null;
    const recordChatUsage = (
      status: AiUsageStatus,
      latencyMs: number,
      errorCode?: string | null,
    ) => {
      if (!this.aiUsageRecorderService) return;
      const modelName = resolvedModelName || primaryModelName;
      const isFallback =
        Boolean(resolvedModelName) &&
        Boolean(primaryModelName) &&
        resolvedModelName !== primaryModelName;
      void this.aiUsageRecorderService.record({
        targets: [{ type: 'USER', id: user.id }],
        feature: AiFeatureType.AI_CHAT,
        status,
        errorCode: errorCode ?? null,
        provider: this.aiService.providerName || 'gemini',
        modelName,
        isFallback,
        latencyMs,
        usage: resolvedUsage ?? null,
        userId: user.id,
        actorRole,
        metadata: {
          messageType: userMessage.type,
          hasMedia,
        },
      });
    };

    const flushPendingDelta = () => {
      if (flushTimer) {
        clearTimeout(flushTimer);
        flushTimer = null;
      }
      if (pendingDelta.length === 0) return;
      seq += 1;
      const deltaPayload: AiChatStreamDeltaPayload = {
        conversationId,
        streamId,
        delta: pendingDelta,
        seq,
      };
      pendingDelta = '';
      this.realtimeGateway.emitToUser(
        user.id,
        'ai.chat.stream.delta',
        deltaPayload,
      );
    };

    try {
      const runtimeSettings = this.aiRuntimeConfigService
        ? await this.aiRuntimeConfigService.getEffectiveSettings()
        : null;
      const historyLimit =
        runtimeSettings?.aiChatHistoryLimit ??
        this.configService.get<number>('ai.chatHistoryLimit', 14);
      const maxOutputTokens =
        runtimeSettings?.aiChatMaxOutputTokens ??
        this.configService.get<number>('ai.chatMaxOutputTokens', 1536);
      const recentHistoryRows = await this.loadRecentHistoryBefore(
        conversationId,
        userMessage,
        historyLimit,
      );

      // Xây dựng câu truy vấn truy xuất Playbook từ lượt hiện tại + bài viết + tin trả lời + lượt user liền trước
      const lastPrevUserRow = [...recentHistoryRows]
        .reverse()
        .find((row) => row.senderRole === AiMessageSenderRole.USER);

      const retrievalQueryParts = [
        userMessage.content,
        replyToMessage?.content ?? '',
        params.preloadedPostPreview?.content?.slice(0, 300) ?? '',
        userMessage.content.trim().length < 40
          ? (lastPrevUserRow?.content ?? '')
          : '',
      ].filter((part) => part.trim().length > 0);

      const retrievedKnowledge = this.knowledgeRetriever.retrieve(
        user.role,
        retrievalQueryParts.join(' '),
      );

      const systemInstruction = buildAiChatSystemInstruction(
        user.role,
        retrievedKnowledge.guides,
      );

      const historyTurns = this.buildBudgetedHistoryTurns(recentHistoryRows);

      const currentMediaParts =
        userMessage.type === AiMessageType.IMAGE ||
        userMessage.type === AiMessageType.AUDIO
          ? await this.mediaFetcherService.fetchAttachmentsAsMediaParts(
              userMessage.attachments ?? [],
              activeStream.abortController.signal,
            )
          : [];

      // Nếu là POST và bài viết có ảnh trên Cloudinary, đính kèm tối đa 2 ảnh minh họa
      if (
        userMessage.type === AiMessageType.POST &&
        params.preloadedPostPreview &&
        !params.preloadedPostPreview.isUnavailable &&
        Array.isArray(params.preloadedPostPreview.media)
      ) {
        const postImageAttachments = params.preloadedPostPreview.media
          .filter((item) => String(item.type) === 'IMAGE' && Boolean(item.url))
          .slice(0, 2)
          .map((item) => ({
            type: 'IMAGE' as const,
            url: item.url,
            mimeType: 'image/jpeg',
          }));
        if (postImageAttachments.length > 0) {
          const postImageParts =
            await this.mediaFetcherService.fetchAttachmentsAsMediaParts(
              postImageAttachments,
              activeStream.abortController.signal,
            );
          currentMediaParts.push(...postImageParts);
        }
      }

      if (activeStream.stoppedByUser) {
        const endPayload: AiChatStreamEndPayload = {
          conversationId,
          streamId,
          userMessageId: userMessage.id,
          message: null,
          stopped: true,
        };
        this.realtimeGateway.emitToUser(
          user.id,
          'ai.chat.stream.end',
          endPayload,
        );
        return;
      }

      const attachedImageCount = currentMediaParts.filter((p) =>
        p.mimeType.startsWith('image/'),
      ).length;
      const attachedAudioCount = currentMediaParts.filter((p) =>
        p.mimeType.startsWith('audio/'),
      ).length;

      const currentTurnText = buildAiChatUserTurnText({
        type: userMessage.type,
        content: userMessage.content ?? '',
        attachedImageCount,
        attachedAudioCount,
        sharedPost: params.preloadedPostPreview,
        replyTo: replyToMessage
          ? {
              senderRole: replyToMessage.senderRole,
              content: replyToMessage.content ?? '',
              type: replyToMessage.type,
            }
          : null,
      });

      for await (const chunk of this.aiService.streamChat(
        {
          systemInstruction,
          history: historyTurns,
          currentTurn: {
            role: 'user',
            text: currentTurnText,
            mediaParts:
              currentMediaParts.length > 0 ? currentMediaParts : undefined,
          },
          maxOutputTokens,
          temperature: 0.2,
          topP: 0.85,
        },
        activeStream.abortController.signal,
      )) {
        resolvedModelName = chunk.modelName || resolvedModelName;
        if (chunk.usage) {
          resolvedUsage = chunk.usage;
        }

        if (chunk.type === 'delta' && chunk.text) {
          accumulatedText += chunk.text;
          pendingDelta += chunk.text;

          if (pendingDelta.length >= DELTA_FLUSH_MIN_CHARS) {
            flushPendingDelta();
          } else if (!flushTimer) {
            flushTimer = setTimeout(flushPendingDelta, DELTA_FLUSH_INTERVAL_MS);
          }
        } else if (chunk.type === 'done' && chunk.blockedBySafety) {
          blockedBySafety = true;
          pendingDelta = '';
          if (flushTimer) {
            clearTimeout(flushTimer);
            flushTimer = null;
          }
          break;
        }
      }

      flushPendingDelta();

      const latencyMs = Date.now() - startedAt;

      if (blockedBySafety) {
        recordChatUsage(
          AiUsageStatus.BLOCKED_SAFETY,
          latencyMs,
          'SAFETY_BLOCKED',
        );
        const savedRefusal = await this.persistAssistantMessage({
          conversationId,
          content: AI_CHAT_SAFETY_REFUSAL_MESSAGE,
          status: AiMessageStatus.COMPLETED,
          modelName: resolvedModelName,
          latencyMs,
        });
        const [hydrated] = await this.hydrateAiMessages([savedRefusal], user);
        const endPayload: AiChatStreamEndPayload = {
          conversationId,
          streamId,
          userMessageId: userMessage.id,
          message: hydrated,
          stopped: false,
          blockedBySafety: true,
        };
        this.realtimeGateway.emitToUser(
          user.id,
          'ai.chat.stream.end',
          endPayload,
        );
        return;
      }

      const finalText = accumulatedText.trim();

      if (activeStream.stoppedByUser) {
        recordChatUsage(AiUsageStatus.STOPPED, latencyMs);
        let savedStopped: AiChatMessageResponse | null = null;
        if (finalText.length > 0) {
          const entity = await this.persistAssistantMessage({
            conversationId,
            content: finalText,
            status: AiMessageStatus.STOPPED,
            modelName: resolvedModelName,
            latencyMs,
          });
          const [hydrated] = await this.hydrateAiMessages([entity], user);
          savedStopped = hydrated;
        }

        const endPayload: AiChatStreamEndPayload = {
          conversationId,
          streamId,
          userMessageId: userMessage.id,
          message: savedStopped,
          stopped: true,
        };
        this.realtimeGateway.emitToUser(
          user.id,
          'ai.chat.stream.end',
          endPayload,
        );
        return;
      }

      if (finalText.length === 0) {
        recordChatUsage(AiUsageStatus.ERROR, latencyMs, 'EMPTY_RESPONSE');
        const errPayload: AiChatStreamErrorPayload = {
          conversationId,
          streamId,
          userMessageId: userMessage.id,
          errorMessage:
            'Lyora AI chưa tạo được phản hồi phù hợp. Bạn vui lòng thử lại nhé.',
          retryable: true,
        };
        this.realtimeGateway.emitToUser(
          user.id,
          'ai.chat.stream.error',
          errPayload,
        );
        return;
      }

      recordChatUsage(AiUsageStatus.SUCCESS, latencyMs);
      const savedAssistant = await this.persistAssistantMessage({
        conversationId,
        content: finalText,
        status: AiMessageStatus.COMPLETED,
        modelName: resolvedModelName,
        latencyMs,
      });
      const [hydratedAssistant] = await this.hydrateAiMessages(
        [savedAssistant],
        user,
      );

      const endPayload: AiChatStreamEndPayload = {
        conversationId,
        streamId,
        userMessageId: userMessage.id,
        message: hydratedAssistant,
        stopped: false,
      };
      this.realtimeGateway.emitToUser(
        user.id,
        'ai.chat.stream.end',
        endPayload,
      );
    } catch (error) {
      flushPendingDelta();

      if (activeStream.stoppedByUser) {
        recordChatUsage(AiUsageStatus.STOPPED, Date.now() - startedAt);
        const partial = accumulatedText.trim();
        let savedStopped: AiChatMessageResponse | null = null;
        if (partial.length > 0) {
          const entity = await this.persistAssistantMessage({
            conversationId,
            content: partial,
            status: AiMessageStatus.STOPPED,
            modelName: resolvedModelName,
            latencyMs: Date.now() - startedAt,
          });
          const [hydrated] = await this.hydrateAiMessages([entity], user);
          savedStopped = hydrated;
        }
        const endPayload: AiChatStreamEndPayload = {
          conversationId,
          streamId,
          userMessageId: userMessage.id,
          message: savedStopped,
          stopped: true,
        };
        this.realtimeGateway.emitToUser(
          user.id,
          'ai.chat.stream.end',
          endPayload,
        );
        return;
      }

      const errorMessage = this.extractSafeErrorMessage(error);
      const failureStatus =
        error instanceof HttpException &&
        error.getStatus() === Number(HttpStatus.TOO_MANY_REQUESTS)
          ? AiUsageStatus.RATE_LIMITED
          : errorMessage.toLowerCase().includes('quá thời gian')
            ? AiUsageStatus.TIMEOUT
            : AiUsageStatus.ERROR;
      const failureCode =
        failureStatus === AiUsageStatus.RATE_LIMITED
          ? 'RATE_LIMITED'
          : failureStatus === AiUsageStatus.TIMEOUT
            ? 'TIMEOUT'
            : 'UPSTREAM_ERROR';
      recordChatUsage(failureStatus, Date.now() - startedAt, failureCode);
      this.logger.warn(
        `AI chat stream failed for user=${user.id}: ${errorMessage}`,
      );

      const errPayload: AiChatStreamErrorPayload = {
        conversationId,
        streamId,
        userMessageId: userMessage.id,
        errorMessage,
        retryable: true,
      };
      this.realtimeGateway.emitToUser(
        user.id,
        'ai.chat.stream.error',
        errPayload,
      );
    } finally {
      if (flushTimer) {
        clearTimeout(flushTimer);
      }
      if (this.activeStreams.get(user.id)?.streamId === streamId) {
        this.activeStreams.delete(user.id);
      }
    }
  }

  private async persistAssistantMessage(params: {
    conversationId: string;
    content: string;
    status: AiMessageStatus;
    modelName: string | null;
    latencyMs: number;
  }): Promise<AiMessage> {
    return this.dataSource.transaction(async (manager) => {
      const msgRepo = manager.getRepository(AiMessage);
      const entity = msgRepo.create({
        aiConversationId: params.conversationId,
        senderRole: AiMessageSenderRole.ASSISTANT,
        type: AiMessageType.TEXT,
        content: params.content,
        attachments: [],
        sharedPostId: null,
        sharedPostUrl: null,
        replyToMessageId: null,
        clientMessageId: null,
        status: params.status,
        modelName: params.modelName,
        latencyMs: params.latencyMs,
      });
      const saved = await msgRepo.save(entity);
      await manager
        .getRepository(AiConversation)
        .update({ id: params.conversationId }, { updatedAt: new Date() });
      return saved;
    });
  }

  private async ensureConversation(userId: string): Promise<AiConversation> {
    const existing = await this.aiConversationRepository.findOne({
      where: { userId, deletedAt: IsNull() },
    });
    if (existing) return existing;

    try {
      const created = this.aiConversationRepository.create({
        userId,
        lastReadAt: null,
      });
      return await this.aiConversationRepository.save(created);
    } catch (error) {
      const dbErr = isDatabaseError(error) ? error : undefined;
      const isUniqueViolation =
        dbErr?.code === '23505' &&
        (dbErr.constraint?.includes('UQ_ai_conversations_user_active') ||
          dbErr.detail?.includes('user_id'));
      if (isUniqueViolation) {
        const winner = await this.aiConversationRepository.findOne({
          where: { userId, deletedAt: IsNull() },
        });
        if (winner) return winner;
      }
      throw error;
    }
  }

  private async loadRecentHistoryBefore(
    conversationId: string,
    anchorMessage: AiMessage,
    limit: number,
  ): Promise<AiMessage[]> {
    const rows = await this.aiMessageRepository
      .createQueryBuilder('m')
      .where('m.deletedAt IS NULL')
      .andWhere('m.aiConversationId = :conversationId', { conversationId })
      .andWhere('m.status != :errorStatus', {
        errorStatus: AiMessageStatus.ERROR,
      })
      .andWhere(
        new Brackets((qb) => {
          qb.where('m.createdAt < :anchorCreatedAt', {
            anchorCreatedAt: anchorMessage.createdAt,
          }).orWhere('(m.createdAt = :anchorCreatedAt AND m.id < :anchorId)', {
            anchorCreatedAt: anchorMessage.createdAt,
            anchorId: anchorMessage.id,
          });
        }),
      )
      .orderBy('m.createdAt', 'DESC')
      .addOrderBy('m.id', 'DESC')
      .take(limit)
      .getMany();

    return [...rows].reverse();
  }

  private buildBudgetedHistoryTurns(rows: AiMessage[]): AiChatTurn[] {
    const turns: AiChatTurn[] = [];
    let totalChars = 0;

    // Duyệt ngược từ mới nhất về cũ nhất để bảo toàn ngữ cảnh gần nhất trong ngân sách ký tự
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      const row = rows[i];
      const text = this.summarizeHistoryRowForModel(row);
      if (!text) continue;
      if (totalChars + text.length > MAX_HISTORY_CHAR_BUDGET) {
        break;
      }
      totalChars += text.length;
      turns.unshift({
        role:
          row.senderRole === AiMessageSenderRole.ASSISTANT ? 'model' : 'user',
        text,
      });
    }

    // Gemini multi-turn nên bắt đầu từ lượt 'user'
    while (turns.length > 0 && turns[0].role === 'model') {
      turns.shift();
    }

    return turns;
  }

  private summarizeHistoryRowForModel(row: AiMessage): string {
    const baseText = (row.content ?? '').trim();
    if (row.senderRole === AiMessageSenderRole.ASSISTANT) {
      return baseText.slice(0, 1800);
    }

    const prefixParts: string[] = [];
    if (row.type === AiMessageType.IMAGE) {
      const count = Array.isArray(row.attachments) ? row.attachments.length : 1;
      prefixParts.push(`[Đã gửi ${count} hình ảnh]`);
    } else if (row.type === AiMessageType.AUDIO) {
      prefixParts.push('[Đã gửi 1 tin nhắn thoại]');
    } else if (row.type === AiMessageType.POST) {
      prefixParts.push(
        `[Đã chia sẻ bài viết Lyora${row.sharedPostId ? ` #${row.sharedPostId}` : ''}]`,
      );
    }

    const combined = [...prefixParts, baseText]
      .filter(Boolean)
      .join(' ')
      .trim();
    return combined.slice(0, 1200);
  }

  private async hydrateAiMessages(
    messages: AiMessage[],
    viewer: RealtimeMessagesActor,
  ): Promise<AiChatMessageResponse[]> {
    if (messages.length === 0) return [];

    const replyToIds = [
      ...new Set(
        messages
          .filter((m) => Boolean(m.replyToMessageId))
          .map((m) => m.replyToMessageId as string),
      ),
    ];

    const replyTargetMap = new Map<string, AiMessage>();
    if (replyToIds.length > 0) {
      const targets = await this.aiMessageRepository.find({
        where: { id: In(replyToIds), deletedAt: IsNull() },
      });
      for (const target of targets) {
        replyTargetMap.set(target.id, target);
      }
    }

    const postIds = [
      ...new Set([
        ...messages
          .filter((m) => m.type === AiMessageType.POST && m.sharedPostId)
          .map((m) => m.sharedPostId as string),
        ...[...replyTargetMap.values()]
          .filter((t) => t.type === AiMessageType.POST && t.sharedPostId)
          .map((t) => t.sharedPostId as string),
      ]),
    ];

    const postPreviewMap =
      postIds.length > 0
        ? await this.messagesService.resolvePostPreviewsMap(viewer, postIds)
        : new Map<string, MessageSharedPostPreview>();

    return messages.map((msg) => {
      const sharedPost =
        msg.type === AiMessageType.POST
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

      let replyTo: AiChatReplyPreview | null = null;
      if (msg.replyToMessageId) {
        const target = replyTargetMap.get(msg.replyToMessageId);
        if (target) {
          const targetAttachments = Array.isArray(target.attachments)
            ? target.attachments
            : [];
          const replySharedPost =
            target.type === AiMessageType.POST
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
            senderRole: target.senderRole,
            senderName:
              target.senderRole === AiMessageSenderRole.ASSISTANT
                ? LYORA_AI_ASSISTANT_NAME
                : 'Bạn',
            type: target.type,
            content: target.content ?? '',
            previewText: buildAiLastMessagePreview(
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
            senderRole: AiMessageSenderRole.USER,
            senderName: 'Tin nhắn',
            type: AiMessageType.TEXT,
            content: '',
            previewText: 'Tin nhắn không còn khả dụng',
            isDeleted: true,
          };
        }
      }

      return {
        id: msg.id,
        conversationId: msg.aiConversationId,
        senderRole: msg.senderRole,
        type: msg.type,
        content: msg.content ?? '',
        attachments: Array.isArray(msg.attachments) ? msg.attachments : [],
        sharedPostId: msg.sharedPostId ?? null,
        sharedPostUrl: msg.sharedPostUrl ?? null,
        sharedPost,
        replyToMessageId: msg.replyToMessageId ?? null,
        replyTo,
        clientMessageId: msg.clientMessageId ?? null,
        status: msg.status,
        modelName: msg.modelName ?? null,
        latencyMs: msg.latencyMs ?? null,
        createdAt: msg.createdAt.toISOString(),
        updatedAt: msg.updatedAt.toISOString(),
      };
    });
  }

  private extractSafeErrorMessage(error: unknown): string {
    if (error instanceof HttpException) {
      const response = error.getResponse();
      if (typeof response === 'string' && response.trim().length > 0) {
        return response;
      }
      if (typeof response === 'object' && response && 'message' in response) {
        const message = (response as { message?: unknown }).message;
        if (Array.isArray(message) && message.length > 0) {
          return String(message[0]);
        }
        if (typeof message === 'string' && message.trim().length > 0) {
          return message;
        }
      }
    }
    return 'Không thể nhận phản hồi từ Lyora AI lúc này. Bạn vui lòng thử lại nhé.';
  }
}
