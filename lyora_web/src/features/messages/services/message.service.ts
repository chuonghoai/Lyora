import { messageRepository, type IMessageRepository } from '../repositories/message.repository';
import type {
  ChatMessage,
  GetConversationMediaParams,
  GetMessagesParams,
  LastMessageSummary,
  MessageAttachment,
  MessageConversationScope,
  MessageReadEvent,
  MessageSharedPostPreview,
  MessageUnreadSummary,
  PaginatedConversationMedia,
  PaginatedMessages,
  SendMessageRealtimePayload,
} from '../types/message.types';

export function formatLastMessagePreview(message: ChatMessage): string {
  const trimmed = message.content?.trim() ?? '';
  if (message.type === 'TEXT') {
    return trimmed.length > 100 ? `${trimmed.slice(0, 97)}...` : trimmed;
  }
  if (message.type === 'IMAGE') {
    if (trimmed) return trimmed.length > 100 ? `${trimmed.slice(0, 97)}...` : trimmed;
    return message.attachments.length > 1
      ? `Đã gửi ${message.attachments.length} hình ảnh`
      : 'Đã gửi một hình ảnh';
  }
  if (message.type === 'VIDEO') {
    if (trimmed) return trimmed.length > 100 ? `${trimmed.slice(0, 97)}...` : trimmed;
    return message.attachments.length > 1
      ? `Đã gửi ${message.attachments.length} video`
      : 'Đã gửi một video';
  }
  if (message.type === 'AUDIO') {
    return 'Đã gửi một tin nhắn thoại';
  }
  if (message.type === 'POST') {
    return 'Đã chia sẻ một bài viết';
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
}

export const messageService = new MessageService(messageRepository);
