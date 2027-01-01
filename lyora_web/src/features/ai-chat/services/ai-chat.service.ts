import type { UserRole } from '@/core';
import type { ChatMessage } from '@/features/messages';
import {
  aiChatRepository,
  type IAiChatRepository,
} from '../repositories/ai-chat.repository';
import {
  LYORA_AI_ASSISTANT_ID,
  LYORA_AI_ASSISTANT_NAME,
  type AiChatLastMessageSummary,
  type AiChatMessage,
  type AiChatRetryAckResponse,
  type AiChatSendAckResponse,
  type AiConversationSummary,
  type AiMediaFilter,
  type AiStreamUiState,
  type PaginatedAiMedia,
  type PaginatedAiMessages,
  type SendAiChatPayload,
} from '../types/ai-chat.types';

export const INITIAL_AI_STREAM_STATE: AiStreamUiState = {
  phase: 'IDLE',
  streamId: null,
  userMessageId: null,
  text: '',
  lastSeq: 0,
  errorMessage: null,
  retryable: false,
};

export function formatAiLastMessagePreview(message: AiChatMessage): string {
  const attachments = Array.isArray(message.attachments)
    ? message.attachments
    : [];
  const trimmed = message.content?.trim() ?? '';
  if (message.type === 'TEXT') {
    return trimmed.length > 100 ? `${trimmed.slice(0, 97)}...` : trimmed;
  }
  if (message.type === 'IMAGE') {
    if (trimmed) {
      return trimmed.length > 100 ? `${trimmed.slice(0, 97)}...` : trimmed;
    }
    return attachments.length > 1
      ? `Đã gửi ${attachments.length} hình ảnh`
      : 'Đã gửi một hình ảnh';
  }
  if (message.type === 'AUDIO') {
    return 'Đã gửi một tin nhắn thoại';
  }
  if (message.type === 'POST') {
    return trimmed
      ? trimmed.length > 100
        ? `${trimmed.slice(0, 97)}...`
        : trimmed
      : 'Đã chia sẻ một bài viết';
  }
  return trimmed;
}

export function toAiLastMessageSummary(
  message: AiChatMessage,
): AiChatLastMessageSummary {
  return {
    id: message.id,
    senderRole: message.senderRole,
    type: message.type,
    content: message.content,
    previewText: formatAiLastMessagePreview(message),
    status: message.status,
    createdAt: message.createdAt,
  };
}

export function mapAiMessageToChatMessage(
  msg: AiChatMessage,
  currentUser: {
    id: string;
    fullName?: string | null;
    avatarUrl?: string | null;
    role?: UserRole;
  } | null,
): ChatMessage {
  const isAssistant = msg.senderRole === 'ASSISTANT';
  const senderId = isAssistant
    ? LYORA_AI_ASSISTANT_ID
    : (currentUser?.id ?? 'current-user');

  return {
    id: msg.id,
    scope: 'SOCIAL',
    conversationId: msg.conversationId,
    senderId,
    sender: isAssistant
      ? {
          id: LYORA_AI_ASSISTANT_ID,
          fullName: LYORA_AI_ASSISTANT_NAME,
          avatarUrl: null,
          role: 'ADMIN',
          isOnline: true,
        }
      : {
          id: senderId,
          fullName: currentUser?.fullName?.trim() || 'Bạn',
          avatarUrl: currentUser?.avatarUrl ?? null,
          role: currentUser?.role ?? 'CLIENT',
          isOnline: true,
        },
    type: msg.type,
    content: msg.content,
    attachments: msg.attachments ?? [],
    sharedPostId: msg.sharedPostId ?? null,
    sharedPostUrl: msg.sharedPostUrl ?? null,
    sharedPost: msg.sharedPost ?? null,
    replyToMessageId: msg.replyToMessageId ?? null,
    replyTo: msg.replyTo
      ? {
          id: msg.replyTo.id,
          senderId:
            msg.replyTo.senderRole === 'ASSISTANT'
              ? LYORA_AI_ASSISTANT_ID
              : senderId,
          senderName: msg.replyTo.senderName,
          type: msg.replyTo.type,
          content: msg.replyTo.content,
          previewText: msg.replyTo.previewText,
          attachments: msg.replyTo.attachments,
          sharedPost: msg.replyTo.sharedPost,
          isDeleted: msg.replyTo.isDeleted,
        }
      : null,
    clientMessageId: msg.clientMessageId ?? null,
    createdAt: msg.createdAt,
    updatedAt: msg.updatedAt,
    deliveryStatus: msg.deliveryStatus ?? 'SENT',
    localErrorMessage: msg.localErrorMessage ?? null,
    isAiAssistant: isAssistant,
    aiStatus: isAssistant ? msg.status : undefined,
  };
}

export class AiChatService {
  private readonly repo: IAiChatRepository;

  constructor(repo: IAiChatRepository) {
    this.repo = repo;
  }

  async getConversation(): Promise<AiConversationSummary> {
    const response = await this.repo.getConversation();
    if (!response.data) {
      throw new Error('Không thể tải thông tin kênh trợ lý Lyora AI');
    }
    return response.data;
  }

  async getMessages(params?: {
    beforeId?: string;
    limit?: number;
  }): Promise<PaginatedAiMessages> {
    const response = await this.repo.getMessages(params);
    return (
      response.data ?? {
        items: [],
        hasMore: false,
        nextBeforeId: null,
      }
    );
  }

  async getMedia(params?: {
    type?: AiMediaFilter;
    page?: number;
    limit?: number;
  }): Promise<PaginatedAiMedia> {
    const response = await this.repo.getMedia(params);
    if (!response.data) {
      return {
        items: [],
        counts: { all: 0, image: 0, audio: 0, post: 0 },
        meta: {
          page: params?.page ?? 1,
          limit: params?.limit ?? 24,
          totalItems: 0,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
        },
      };
    }
    return response.data;
  }

  async markRead(): Promise<void> {
    await this.repo.markRead();
  }

  async clearHistory(): Promise<void> {
    await this.repo.clearHistory();
  }

  sendMessageRealtime(payload: SendAiChatPayload): Promise<AiChatSendAckResponse> {
    return this.repo.sendMessageRealtime(payload);
  }

  stopStreamRealtime(streamId: string): Promise<{ stopped: boolean }> {
    return this.repo.stopStreamRealtime(streamId);
  }

  retryMessageRealtime(userMessageId: string): Promise<AiChatRetryAckResponse> {
    return this.repo.retryMessageRealtime(userMessageId);
  }
}

export const aiChatService = new AiChatService(aiChatRepository);
