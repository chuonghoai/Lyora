import { apiClient, CORE_CONSTANTS, webSocketService, type ApiResponse } from '@/core';
import type {
  GetConversationMediaParams,
  GetMessagesParams,
  MessageAttachment,
  MessageConversationScope,
  MessageReadEvent,
  MessageSharedPostPreview,
  MessageUnreadSummary,
  PaginatedConversationMedia,
  PaginatedMessages,
  ChatMessage,
  SendMessageRealtimePayload,
} from '../types/message.types';

export interface IMessageRepository {
  getMessages(
    scope: MessageConversationScope,
    conversationId: string,
    params?: GetMessagesParams,
  ): Promise<ApiResponse<PaginatedMessages>>;
  getConversationMedia(
    scope: MessageConversationScope,
    conversationId: string,
    params?: GetConversationMediaParams,
  ): Promise<ApiResponse<PaginatedConversationMedia>>;
  getPostPreview(postId: string): Promise<ApiResponse<MessageSharedPostPreview>>;
  getUnreadSummary(): Promise<ApiResponse<MessageUnreadSummary>>;
  markConversationRead(
    scope: MessageConversationScope,
    conversationId: string,
  ): Promise<ApiResponse<MessageReadEvent>>;
  uploadMedia(files: File[]): Promise<ApiResponse<MessageAttachment[]>>;
  sendMessageRealtime(payload: SendMessageRealtimePayload): Promise<ChatMessage>;
  emitTypingStart(scope: MessageConversationScope, conversationId: string): boolean;
  emitTypingStop(scope: MessageConversationScope, conversationId: string): boolean;
}

export class MessageRepository implements IMessageRepository {
  private readonly endpoint = CORE_CONSTANTS.API_ENDPOINTS.MESSAGES;

  getMessages(
    scope: MessageConversationScope,
    conversationId: string,
    params?: GetMessagesParams,
  ): Promise<ApiResponse<PaginatedMessages>> {
    return apiClient.get<
      ApiResponse<PaginatedMessages>,
      ApiResponse<PaginatedMessages>
    >(
      `${this.endpoint}/${scope}/${encodeURIComponent(conversationId)}`,
      { params },
    );
  }

  getConversationMedia(
    scope: MessageConversationScope,
    conversationId: string,
    params?: GetConversationMediaParams,
  ): Promise<ApiResponse<PaginatedConversationMedia>> {
    return apiClient.get<
      ApiResponse<PaginatedConversationMedia>,
      ApiResponse<PaginatedConversationMedia>
    >(
      `${this.endpoint}/${scope}/${encodeURIComponent(conversationId)}/media`,
      { params },
    );
  }

  getPostPreview(postId: string): Promise<ApiResponse<MessageSharedPostPreview>> {
    return apiClient.get<
      ApiResponse<MessageSharedPostPreview>,
      ApiResponse<MessageSharedPostPreview>
    >(
      `${this.endpoint}/post-preview/${encodeURIComponent(postId)}`,
    );
  }

  getUnreadSummary(): Promise<ApiResponse<MessageUnreadSummary>> {
    return apiClient.get<
      ApiResponse<MessageUnreadSummary>,
      ApiResponse<MessageUnreadSummary>
    >(`${this.endpoint}/unread-summary`);
  }

  markConversationRead(
    scope: MessageConversationScope,
    conversationId: string,
  ): Promise<ApiResponse<MessageReadEvent>> {
    return apiClient.post<
      ApiResponse<MessageReadEvent>,
      ApiResponse<MessageReadEvent>
    >(`${this.endpoint}/${scope}/${encodeURIComponent(conversationId)}/read`);
  }

  uploadMedia(files: File[]): Promise<ApiResponse<MessageAttachment[]>> {
    const formData = new FormData();
    for (const file of files) {
      formData.append('files', file);
    }
    return apiClient.post<
      ApiResponse<MessageAttachment[]>,
      ApiResponse<MessageAttachment[]>
    >(
      `${this.endpoint}/upload`,
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      },
    );
  }

  sendMessageRealtime(payload: SendMessageRealtimePayload): Promise<ChatMessage> {
    return webSocketService.emitWithAck<SendMessageRealtimePayload, ChatMessage>(
      'message.send',
      payload,
    );
  }

  emitTypingStart(
    scope: MessageConversationScope,
    conversationId: string,
  ): boolean {
    return webSocketService.send('message.typing.start', {
      scope,
      conversationId,
    });
  }

  emitTypingStop(
    scope: MessageConversationScope,
    conversationId: string,
  ): boolean {
    return webSocketService.send('message.typing.stop', {
      scope,
      conversationId,
    });
  }
}

export const messageRepository = new MessageRepository();
