import { apiClient, CORE_CONSTANTS, webSocketService, type ApiResponse } from '@/core';
import type {
  ConversationMessageSummary,
  CreateConversationSummaryPayload,
  GetConversationMediaParams,
  GetMessagesParams,
  MessageAttachment,
  MessageConversationScope,
  MessageReactionSummary,
  MessageReactionType,
  MessageReactionUpdatedEvent,
  MessageReadEvent,
  MessageRecalledEvent,
  MessageSharedPostPreview,
  MessageUnreadSummary,
  PaginatedConversationMedia,
  PaginatedMessageSearch,
  PaginatedMessages,
  ChatMessage,
  ReactMessageRealtimePayload,
  RemoveMessageReactionRealtimePayload,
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
  getMessageReactions(messageId: string): Promise<ApiResponse<MessageReactionSummary>>;
  reactMessageRest(
    messageId: string,
    type: MessageReactionType,
  ): Promise<ApiResponse<MessageReactionUpdatedEvent>>;
  removeMessageReactionRest(
    messageId: string,
    type?: MessageReactionType,
  ): Promise<ApiResponse<MessageReactionUpdatedEvent>>;
  reactMessageRealtime(
    payload: ReactMessageRealtimePayload,
  ): Promise<MessageReactionUpdatedEvent>;
  removeMessageReactionRealtime(
    payload: RemoveMessageReactionRealtimePayload,
  ): Promise<MessageReactionUpdatedEvent>;
  recallMessageRest(
    messageId: string,
  ): Promise<ApiResponse<MessageRecalledEvent>>;
  recallMessageRealtime(messageId: string): Promise<MessageRecalledEvent>;
  searchMessages(
    scope: MessageConversationScope,
    conversationId: string,
    params: { q: string; page?: number; limit?: number },
  ): Promise<ApiResponse<ChatMessage[] | PaginatedMessageSearch>>;
  emitTypingStart(scope: MessageConversationScope, conversationId: string): boolean;
  emitTypingStop(scope: MessageConversationScope, conversationId: string): boolean;
  getConversationSummaries(
    conversationId: string,
  ): Promise<ApiResponse<ConversationMessageSummary[]>>;
  getConversationSummaryById(
    conversationId: string,
    summaryId: string,
  ): Promise<ApiResponse<ConversationMessageSummary>>;
  createConversationSummary(
    conversationId: string,
    payload?: CreateConversationSummaryPayload,
  ): Promise<ApiResponse<ConversationMessageSummary>>;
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

  getMessageReactions(
    messageId: string,
  ): Promise<ApiResponse<MessageReactionSummary>> {
    return apiClient.get<
      ApiResponse<MessageReactionSummary>,
      ApiResponse<MessageReactionSummary>
    >(`${this.endpoint}/${encodeURIComponent(messageId)}/reactions`);
  }

  reactMessageRest(
    messageId: string,
    type: MessageReactionType,
  ): Promise<ApiResponse<MessageReactionUpdatedEvent>> {
    return apiClient.post<
      ApiResponse<MessageReactionUpdatedEvent>,
      ApiResponse<MessageReactionUpdatedEvent>
    >(`${this.endpoint}/${encodeURIComponent(messageId)}/reactions`, { type });
  }

  removeMessageReactionRest(
    messageId: string,
    type?: MessageReactionType,
  ): Promise<ApiResponse<MessageReactionUpdatedEvent>> {
    return apiClient.delete<
      ApiResponse<MessageReactionUpdatedEvent>,
      ApiResponse<MessageReactionUpdatedEvent>
    >(`${this.endpoint}/${encodeURIComponent(messageId)}/reactions`, {
      params: type ? { type } : undefined,
    });
  }

  reactMessageRealtime(
    payload: ReactMessageRealtimePayload,
  ): Promise<MessageReactionUpdatedEvent> {
    return webSocketService.emitWithAck<
      ReactMessageRealtimePayload,
      MessageReactionUpdatedEvent
    >('message.react', payload);
  }

  removeMessageReactionRealtime(
    payload: RemoveMessageReactionRealtimePayload,
  ): Promise<MessageReactionUpdatedEvent> {
    return webSocketService.emitWithAck<
      RemoveMessageReactionRealtimePayload,
      MessageReactionUpdatedEvent
    >('message.reaction.remove', payload);
  }

  recallMessageRest(
    messageId: string,
  ): Promise<ApiResponse<MessageRecalledEvent>> {
    return apiClient.post<
      ApiResponse<MessageRecalledEvent>,
      ApiResponse<MessageRecalledEvent>
    >(`${this.endpoint}/${encodeURIComponent(messageId)}/recall`);
  }

  recallMessageRealtime(messageId: string): Promise<MessageRecalledEvent> {
    return webSocketService.emitWithAck<
      { messageId: string },
      MessageRecalledEvent
    >('message.recall', { messageId });
  }

  searchMessages(
    scope: MessageConversationScope,
    conversationId: string,
    params: { q: string; page?: number; limit?: number },
  ): Promise<ApiResponse<ChatMessage[] | PaginatedMessageSearch>> {
    return apiClient.get<
      ApiResponse<ChatMessage[] | PaginatedMessageSearch>,
      ApiResponse<ChatMessage[] | PaginatedMessageSearch>
    >(
      `${this.endpoint}/${scope}/${encodeURIComponent(conversationId)}/search`,
      { params },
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

  getConversationSummaries(
    conversationId: string,
  ): Promise<ApiResponse<ConversationMessageSummary[]>> {
    return apiClient.get<
      ApiResponse<ConversationMessageSummary[]>,
      ApiResponse<ConversationMessageSummary[]>
    >(`${this.endpoint}/SOCIAL/${encodeURIComponent(conversationId)}/summaries`);
  }

  getConversationSummaryById(
    conversationId: string,
    summaryId: string,
  ): Promise<ApiResponse<ConversationMessageSummary>> {
    return apiClient.get<
      ApiResponse<ConversationMessageSummary>,
      ApiResponse<ConversationMessageSummary>
    >(
      `${this.endpoint}/SOCIAL/${encodeURIComponent(conversationId)}/summaries/${encodeURIComponent(summaryId)}`,
    );
  }

  createConversationSummary(
    conversationId: string,
    payload?: CreateConversationSummaryPayload,
  ): Promise<ApiResponse<ConversationMessageSummary>> {
    return apiClient.post<
      ApiResponse<ConversationMessageSummary>,
      ApiResponse<ConversationMessageSummary>
    >(
      `${this.endpoint}/SOCIAL/${encodeURIComponent(conversationId)}/summaries`,
      payload ?? {},
    );
  }
}

export const messageRepository = new MessageRepository();
