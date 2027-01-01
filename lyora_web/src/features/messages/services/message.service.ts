import { webSocketService, type UserRole } from '@/core';
import { messageRepository, type IMessageRepository } from '../repositories/message.repository';
import type {
  ChatMessage,
  ConversationMessageSummary,
  CreateConversationSummaryPayload,
  GetConversationMediaParams,
  GetMessagesParams,
  LastMessageSummary,
  MessageAttachment,
  MessageConversationScope,
  MessageReactionBreakdown,
  MessageReactionSummary,
  MessageReactionType,
  MessageReactionUpdatedEvent,
  MessageReactorSummary,
  MessageReadEvent,
  MessageRecalledEvent,
  MessageSharedPostPreview,
  MessageUnreadSummary,
  PaginatedConversationMedia,
  PaginatedMessageSearch,
  PaginatedMessages,
  ReactMessageRealtimePayload,
  RemoveMessageReactionRealtimePayload,
  SendMessageRealtimePayload,
} from '../types/message.types';

export const MAX_MESSAGE_REACTION_COUNT_PER_TYPE = 50;

export const MESSAGE_REACTION_TYPES: readonly MessageReactionType[] = [
  'LIKE',
  'LOVE',
  'HAHA',
  'WOW',
  'SAD',
  'ANGRY',
];

export function createEmptyMessageReactionBreakdown(): MessageReactionBreakdown {
  return {
    LIKE: 0,
    LOVE: 0,
    HAHA: 0,
    WOW: 0,
    SAD: 0,
    ANGRY: 0,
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

function recomputeMessageReactionSummary(
  reactors: MessageReactorSummary[],
): MessageReactionSummary {
  const breakdown = createEmptyMessageReactionBreakdown();
  let totalCount = 0;

  const normalizedReactors = (Array.isArray(reactors) ? reactors : [])
    .map((reactor) => {
      const nextBreakdown: Partial<Record<MessageReactionType, number>> = {};
      let reactorTotal = 0;
      for (const type of MESSAGE_REACTION_TYPES) {
        const count = Math.min(
          MAX_MESSAGE_REACTION_COUNT_PER_TYPE,
          Math.max(0, Math.floor(reactor?.breakdown?.[type] ?? 0)),
        );
        if (count > 0) {
          nextBreakdown[type] = count;
          breakdown[type] += count;
          reactorTotal += count;
        }
      }
      if (reactorTotal <= 0) return null;
      totalCount += reactorTotal;
      const fallbackType =
        (nextBreakdown[reactor.lastReactionType]
          ? reactor.lastReactionType
          : MESSAGE_REACTION_TYPES.find((t) => Boolean(nextBreakdown[t]))) ??
        'LOVE';
      return {
        ...reactor,
        totalCount: reactorTotal,
        lastReactionType: fallbackType,
        breakdown: nextBreakdown,
      };
    })
    .filter((item): item is MessageReactorSummary => item !== null)
    .sort((a, b) =>
      (b.lastReactedAt ?? '').localeCompare(a.lastReactedAt ?? ''),
    );

  const topTypes = MESSAGE_REACTION_TYPES.filter((t) => breakdown[t] > 0)
    .sort((a, b) => breakdown[b] - breakdown[a])
    .slice(0, 3);

  return {
    totalCount,
    breakdown,
    topTypes,
    reactors: normalizedReactors,
  };
}

export function getMyMessageReactionState(
  summary: MessageReactionSummary | undefined,
  currentUserId: string | null | undefined,
): {
  hasReacted: boolean;
  myTotalCount: number;
  myLastReactionType: MessageReactionType | null;
  myBreakdown: Partial<Record<MessageReactionType, number>>;
} {
  if (!summary || !currentUserId) {
    return {
      hasReacted: false,
      myTotalCount: 0,
      myLastReactionType: null,
      myBreakdown: {},
    };
  }
  const safeReactors = Array.isArray(summary.reactors) ? summary.reactors : [];
  const mine = safeReactors.find((r) => r?.userId === currentUserId);
  if (!mine || mine.totalCount <= 0) {
    return {
      hasReacted: false,
      myTotalCount: 0,
      myLastReactionType: null,
      myBreakdown: {},
    };
  }
  return {
    hasReacted: true,
    myTotalCount: mine.totalCount,
    myLastReactionType: mine.lastReactionType,
    myBreakdown: mine.breakdown ?? {},
  };
}

export function applyOptimisticMessageReaction(
  summary: MessageReactionSummary | undefined,
  actor: {
    id: string;
    fullName: string;
    avatarUrl: string | null;
    role: UserRole;
  },
  type: MessageReactionType,
): MessageReactionSummary {
  const baseReactors = Array.isArray(summary?.reactors) ? summary.reactors : [];
  const nowIso = new Date().toISOString();
  const existingIdx = baseReactors.findIndex((r) => r.userId === actor.id);

  let nextReactors: MessageReactorSummary[];
  if (existingIdx === -1) {
    const newReactor: MessageReactorSummary = {
      userId: actor.id,
      fullName: actor.fullName || 'Bạn',
      avatarUrl: actor.avatarUrl ?? null,
      role: actor.role,
      totalCount: 1,
      lastReactionType: type,
      lastReactedAt: nowIso,
      breakdown: { [type]: 1 },
    };
    nextReactors = [newReactor, ...baseReactors];
  } else {
    nextReactors = baseReactors.map((reactor, idx) => {
      if (idx !== existingIdx) return reactor;
      const prevCount = reactor.breakdown[type] ?? 0;
      const nextCount = Math.min(
        MAX_MESSAGE_REACTION_COUNT_PER_TYPE,
        prevCount + 1,
      );
      return {
        ...reactor,
        fullName: actor.fullName || reactor.fullName,
        avatarUrl: actor.avatarUrl ?? reactor.avatarUrl,
        lastReactionType: type,
        lastReactedAt: nowIso,
        breakdown: {
          ...reactor.breakdown,
          [type]: nextCount,
        },
      };
    });
  }

  return recomputeMessageReactionSummary(nextReactors);
}

export function applyOptimisticMessageReactionRemove(
  summary: MessageReactionSummary | undefined,
  actorId: string,
  type?: MessageReactionType,
): MessageReactionSummary {
  if (!summary || !Array.isArray(summary.reactors) || summary.reactors.length === 0) {
    return createEmptyMessageReactionSummary();
  }

  const nextReactors = summary.reactors
    .map((reactor) => {
      if (reactor.userId !== actorId) return reactor;
      if (!type) return null;
      const nextBreakdown = { ...reactor.breakdown };
      delete nextBreakdown[type];
      return {
        ...reactor,
        breakdown: nextBreakdown,
      };
    })
    .filter((item): item is MessageReactorSummary => item !== null);

  return recomputeMessageReactionSummary(nextReactors);
}

export function formatLastMessagePreview(message: ChatMessage): string {
  if (message.isRecalled) {
    return 'Tin nhắn đã được thu hồi';
  }
  const attachments = Array.isArray(message.attachments)
    ? message.attachments
    : [];
  const trimmed = message.content?.trim() ?? '';
  if (message.type === 'TEXT') {
    return trimmed.length > 100 ? `${trimmed.slice(0, 97)}...` : trimmed;
  }
  if (message.type === 'IMAGE') {
    if (trimmed) return trimmed.length > 100 ? `${trimmed.slice(0, 97)}...` : trimmed;
    return attachments.length > 1
      ? `Đã gửi ${attachments.length} hình ảnh`
      : 'Đã gửi một hình ảnh';
  }
  if (message.type === 'VIDEO') {
    if (trimmed) return trimmed.length > 100 ? `${trimmed.slice(0, 97)}...` : trimmed;
    return attachments.length > 1
      ? `Đã gửi ${attachments.length} video`
      : 'Đã gửi một video';
  }
  if (message.type === 'AUDIO') {
    return 'Đã gửi một tin nhắn thoại';
  }
  if (message.type === 'FILE') {
    if (attachments.length === 1 && attachments[0]?.fileName) {
      return `Tệp đính kèm: ${attachments[0].fileName}`;
    }
    return attachments.length > 1
      ? `Đã gửi ${attachments.length} tệp đính kèm`
      : 'Đã gửi một tệp đính kèm';
  }
  if (message.type === 'POST') {
    return 'Đã chia sẻ một bài viết';
  }
  if (message.type === 'SYSTEM') {
    return trimmed.length > 100 ? `${trimmed.slice(0, 97)}...` : trimmed;
  }
  return trimmed;
}

export function toLastMessageSummary(message: ChatMessage): LastMessageSummary {
  return {
    id: message.id,
    type: message.type,
    content: message.content,
    previewText: formatLastMessagePreview(message),
    senderId: message.senderId,
    senderName: message.sender?.fullName ?? 'Người dùng Lyora',
    createdAt: message.createdAt,
  };
}

export class MessageService {
  private readonly repo: IMessageRepository;

  constructor(repo: IMessageRepository) {
    this.repo = repo;
  }

  async getMessages(
    scope: MessageConversationScope,
    conversationId: string,
    params?: GetMessagesParams,
  ): Promise<PaginatedMessages> {
    const response = await this.repo.getMessages(scope, conversationId, params);
    return (
      response.data ?? {
        items: [],
        hasMore: false,
        nextBeforeId: null,
      }
    );
  }

  async getConversationMedia(
    scope: MessageConversationScope,
    conversationId: string,
    params?: GetConversationMediaParams,
  ): Promise<PaginatedConversationMedia> {
    const response = await this.repo.getConversationMedia(
      scope,
      conversationId,
      params,
    );
    const raw = response.data as unknown;
    if (!raw) {
      throw new Error('Không thể tải dữ liệu phương tiện của cuộc hội thoại');
    }
    if (Array.isArray(raw)) {
      const items = raw as PaginatedConversationMedia['items'];
      return {
        items,
        counts: {
          all: items.length,
          image: items.filter((item) => item.type === 'IMAGE').length,
          video: items.filter((item) => item.type === 'VIDEO').length,
          audio: items.filter((item) => item.type === 'AUDIO').length,
          post: items.filter((item) => item.type === 'POST').length,
        },
        meta: response.meta ?? {
          page: params?.page ?? 1,
          limit: params?.limit ?? 8,
          totalItems: items.length,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
        },
      };
    }
    return raw as PaginatedConversationMedia;
  }

  async getPostPreview(postId: string): Promise<MessageSharedPostPreview> {
    const response = await this.repo.getPostPreview(postId);
    if (!response.data) {
      throw new Error('Không tìm thấy bài viết');
    }
    return response.data;
  }

  async getUnreadSummary(): Promise<MessageUnreadSummary> {
    const response = await this.repo.getUnreadSummary();
    return (
      response.data ?? {
        total: 0,
        socialTotal: 0,
        direct: 0,
        group: 0,
        supportClient: 0,
        supportAdmin: 0,
        byConversation: {},
      }
    );
  }

  async markConversationRead(
    scope: MessageConversationScope,
    conversationId: string,
  ): Promise<MessageReadEvent> {
    const response = await this.repo.markConversationRead(scope, conversationId);
    return (
      response.data ?? {
        scope,
        conversationId,
        userId: '',
        readAt: new Date().toISOString(),
      }
    );
  }

  async uploadMedia(files: File[]): Promise<MessageAttachment[]> {
    const response = await this.repo.uploadMedia(files);
    return response.data ?? [];
  }

  sendMessageRealtime(payload: SendMessageRealtimePayload): Promise<ChatMessage> {
    return this.repo.sendMessageRealtime(payload);
  }

  async getMessageReactions(messageId: string): Promise<MessageReactionSummary> {
    const response = await this.repo.getMessageReactions(messageId);
    return response.data ?? createEmptyMessageReactionSummary();
  }

  async reactMessageRealtime(
    payload: ReactMessageRealtimePayload,
  ): Promise<MessageReactionUpdatedEvent> {
    if (webSocketService.getStatus() === 'CONNECTED') {
      return this.repo.reactMessageRealtime(payload);
    }
    const response = await this.repo.reactMessageRest(
      payload.messageId,
      payload.type,
    );
    if (!response.data) {
      throw new Error('Không thể thả cảm xúc cho tin nhắn');
    }
    return response.data;
  }

  async removeMessageReactionRealtime(
    payload: RemoveMessageReactionRealtimePayload,
  ): Promise<MessageReactionUpdatedEvent> {
    if (webSocketService.getStatus() === 'CONNECTED') {
      return this.repo.removeMessageReactionRealtime(payload);
    }
    const response = await this.repo.removeMessageReactionRest(
      payload.messageId,
      payload.type,
    );
    if (!response.data) {
      throw new Error('Không thể gỡ cảm xúc của tin nhắn');
    }
    return response.data;
  }

  async recallMessage(messageId: string): Promise<MessageRecalledEvent> {
    if (webSocketService.getStatus() === 'CONNECTED') {
      return this.repo.recallMessageRealtime(messageId);
    }
    const response = await this.repo.recallMessageRest(messageId);
    if (!response.data) {
      throw new Error('Không thể thu hồi tin nhắn lúc này');
    }
    return response.data;
  }

  async searchMessages(
    scope: MessageConversationScope,
    conversationId: string,
    params: { q: string; page?: number; limit?: number },
  ): Promise<PaginatedMessageSearch> {
    const response = await this.repo.searchMessages(scope, conversationId, params);
    const defaultMeta = {
      page: params.page ?? 1,
      limit: params.limit ?? 20,
      totalItems: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPrevPage: false,
    };
    const raw = response.data as unknown;
    if (Array.isArray(raw)) {
      const items = raw as ChatMessage[];
      return {
        items,
        meta: response.meta ?? {
          ...defaultMeta,
          totalItems: items.length,
          totalPages: items.length > 0 ? 1 : 0,
        },
      };
    }
    if (
      raw &&
      typeof raw === 'object' &&
      'items' in raw &&
      Array.isArray((raw as PaginatedMessageSearch).items)
    ) {
      const paginated = raw as PaginatedMessageSearch;
      return {
        items: paginated.items,
        meta: paginated.meta ?? response.meta ?? defaultMeta,
      };
    }
    return {
      items: [],
      meta: response.meta ?? defaultMeta,
    };
  }

  emitTypingStart(
    scope: MessageConversationScope,
    conversationId: string,
  ): boolean {
    return this.repo.emitTypingStart(scope, conversationId);
  }

  emitTypingStop(
    scope: MessageConversationScope,
    conversationId: string,
  ): boolean {
    return this.repo.emitTypingStop(scope, conversationId);
  }

  async getConversationSummaries(
    conversationId: string,
  ): Promise<ConversationMessageSummary[]> {
    const response = await this.repo.getConversationSummaries(conversationId);
    return Array.isArray(response.data) ? response.data : [];
  }

  async getConversationSummaryById(
    conversationId: string,
    summaryId: string,
  ): Promise<ConversationMessageSummary> {
    const response = await this.repo.getConversationSummaryById(
      conversationId,
      summaryId,
    );
    if (!response.data) {
      throw new Error('Không tìm thấy bản tóm tắt tin nhắn');
    }
    return response.data;
  }

  async createConversationSummary(
    conversationId: string,
    payload?: CreateConversationSummaryPayload,
  ): Promise<ConversationMessageSummary> {
    const response = await this.repo.createConversationSummary(
      conversationId,
      payload,
    );
    if (!response.data) {
      throw new Error('Không thể tóm tắt tin nhắn lúc này');
    }
    return response.data;
  }
}

export const messageService = new MessageService(messageRepository);
