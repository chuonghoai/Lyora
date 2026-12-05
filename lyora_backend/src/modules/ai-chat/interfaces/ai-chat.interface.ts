import { PaginationMetaDto } from '../../../common/dto/api-response.dto';
import { UserRole } from '../../../common/enums/role.enum';
import type {
  MessageAttachment,
  MessageSharedPostPreview,
} from '../../messages/interfaces/message.interface';
import {
  AiMessageSenderRole,
  AiMessageStatus,
  AiMessageType,
} from '../enums/ai-chat.enums';

export const LYORA_AI_ASSISTANT_ID = 'lyora-ai-assistant';
export const LYORA_AI_ASSISTANT_NAME = 'Lyora AI';

export interface AiChatLastMessageSummary {
  id: string;
  senderRole: AiMessageSenderRole;
  type: AiMessageType;
  content: string;
  previewText: string;
  status: AiMessageStatus;
  createdAt: string;
}

export interface AiConversationSummaryResponse {
  id: string;
  assistantId: string;
  assistantName: string;
  assistantRoleLabel: string;
  userRole: UserRole;
  isAiAvailable: boolean;
  quickPrompts: string[];
  lastMessage: AiChatLastMessageSummary | null;
  createdAt: string;
  updatedAt: string;
}

export interface AiChatReplyPreview {
  id: string;
  senderRole: AiMessageSenderRole;
  senderName: string;
  type: AiMessageType;
  content: string;
  previewText: string;
  attachments?: MessageAttachment[];
  sharedPost?: MessageSharedPostPreview | null;
  isDeleted?: boolean;
}

export interface AiChatMessageResponse {
  id: string;
  conversationId: string;
  senderRole: AiMessageSenderRole;
  type: AiMessageType;
  content: string;
  attachments: MessageAttachment[];
  sharedPostId: string | null;
  sharedPostUrl: string | null;
  sharedPost: MessageSharedPostPreview | null;
  replyToMessageId: string | null;
  replyTo: AiChatReplyPreview | null;
  clientMessageId: string | null;
  status: AiMessageStatus;
  modelName: string | null;
  latencyMs: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedAiMessagesResponse {
  items: AiChatMessageResponse[];
  hasMore: boolean;
  nextBeforeId: string | null;
}

export interface AiMediaItemResponse {
  id: string;
  messageId: string;
  type: 'IMAGE' | 'AUDIO' | 'POST';
  url: string | null;
  thumbnailUrl: string | null;
  fileName: string | null;
  mimeType: string | null;
  size: number | null;
  duration: number | null;
  sharedPost: MessageSharedPostPreview | null;
  createdAt: string;
  senderRole: AiMessageSenderRole;
}

export interface PaginatedAiMediaResponse {
  items: AiMediaItemResponse[];
  counts: {
    all: number;
    image: number;
    audio: number;
    post: number;
  };
  meta: PaginationMetaDto;
}

export interface AiChatSendAckResponse {
  conversationId: string;
  userMessage: AiChatMessageResponse;
  streamId: string;
}

export interface AiChatRetryAckResponse {
  conversationId: string;
  streamId: string;
}

export interface AiChatStreamStartPayload {
  conversationId: string;
  streamId: string;
  userMessageId: string;
  createdAt: string;
}

export interface AiChatStreamDeltaPayload {
  conversationId: string;
  streamId: string;
  delta: string;
  seq: number;
}

export interface AiChatStreamEndPayload {
  conversationId: string;
  streamId: string;
  userMessageId: string;
  message: AiChatMessageResponse | null;
  stopped: boolean;
  blockedBySafety?: boolean;
}

export interface AiChatStreamErrorPayload {
  conversationId: string;
  streamId: string;
  userMessageId: string;
  errorMessage: string;
  retryable: boolean;
}
