import {
  apiClient,
  CORE_CONSTANTS,
  webSocketService,
  type ApiResponse,
} from '@/core';
import type {
  AiChatRetryAckResponse,
  AiChatSendAckResponse,
  AiConversationSummary,
  AiMediaFilter,
  PaginatedAiMedia,
  PaginatedAiMessages,
  SendAiChatPayload,
} from '../types/ai-chat.types';

export interface IAiChatRepository {
  getConversation(): Promise<ApiResponse<AiConversationSummary>>;
  getMessages(params?: {
    beforeId?: string;
    limit?: number;
  }): Promise<ApiResponse<PaginatedAiMessages>>;
  getMedia(params?: {
    type?: AiMediaFilter;
    page?: number;
    limit?: number;
  }): Promise<ApiResponse<PaginatedAiMedia>>;
  markRead(): Promise<ApiResponse<{ conversationId: string; readAt: string }>>;
  clearHistory(): Promise<ApiResponse<{ conversationId: string; cleared: boolean }>>;
  sendMessageRealtime(payload: SendAiChatPayload): Promise<AiChatSendAckResponse>;
  stopStreamRealtime(streamId: string): Promise<{ stopped: boolean }>;
  retryMessageRealtime(userMessageId: string): Promise<AiChatRetryAckResponse>;
}

export class AiChatRepository implements IAiChatRepository {
  private readonly endpoint = CORE_CONSTANTS.API_ENDPOINTS.AI_CHAT;

  getConversation(): Promise<ApiResponse<AiConversationSummary>> {
    return apiClient.get<
      ApiResponse<AiConversationSummary>,
      ApiResponse<AiConversationSummary>
    >(`${this.endpoint}/conversation`);
  }

  getMessages(params?: {
    beforeId?: string;
    limit?: number;
  }): Promise<ApiResponse<PaginatedAiMessages>> {
    return apiClient.get<
      ApiResponse<PaginatedAiMessages>,
      ApiResponse<PaginatedAiMessages>
    >(`${this.endpoint}/messages`, { params });
  }

  getMedia(params?: {
    type?: AiMediaFilter;
    page?: number;
    limit?: number;
  }): Promise<ApiResponse<PaginatedAiMedia>> {
    return apiClient.get<
      ApiResponse<PaginatedAiMedia>,
      ApiResponse<PaginatedAiMedia>
    >(`${this.endpoint}/media`, { params });
  }

  markRead(): Promise<ApiResponse<{ conversationId: string; readAt: string }>> {
    return apiClient.post<
      ApiResponse<{ conversationId: string; readAt: string }>,
      ApiResponse<{ conversationId: string; readAt: string }>
    >(`${this.endpoint}/read`);
  }

  clearHistory(): Promise<
    ApiResponse<{ conversationId: string; cleared: boolean }>
  > {
    return apiClient.delete<
      ApiResponse<{ conversationId: string; cleared: boolean }>,
      ApiResponse<{ conversationId: string; cleared: boolean }>
    >(`${this.endpoint}/messages`);
  }

  sendMessageRealtime(payload: SendAiChatPayload): Promise<AiChatSendAckResponse> {
    return webSocketService.emitWithAck<SendAiChatPayload, AiChatSendAckResponse>(
      'ai.chat.send',
      payload,
      15_000,
    );
  }

  stopStreamRealtime(streamId: string): Promise<{ stopped: boolean }> {
    return webSocketService.emitWithAck<{ streamId: string }, { stopped: boolean }>(
      'ai.chat.stop',
      { streamId },
      8_000,
    );
  }

  retryMessageRealtime(userMessageId: string): Promise<AiChatRetryAckResponse> {
    return webSocketService.emitWithAck<
      { userMessageId: string },
      AiChatRetryAckResponse
    >('ai.chat.retry', { userMessageId }, 15_000);
  }
}

export const aiChatRepository = new AiChatRepository();
