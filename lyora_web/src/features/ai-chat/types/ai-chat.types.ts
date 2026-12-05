import type { PaginationMeta, UserRole } from '@/core';
import type {
  MessageAttachment,
  MessageDeliveryStatus,
  MessageSharedPostPreview,
} from '@/features/messages';

export type AiMessageSenderRole = 'USER' | 'ASSISTANT';
export type AiMessageType = 'TEXT' | 'IMAGE' | 'AUDIO' | 'POST';
export type AiMessageStatus = 'COMPLETED' | 'STOPPED' | 'ERROR';
export type AiMediaFilter = 'ALL' | 'IMAGE' | 'AUDIO' | 'POST';

export const LYORA_AI_ASSISTANT_ID = 'lyora-ai-assistant';
export const LYORA_AI_ASSISTANT_NAME = 'Lyora AI';
export const MAX_AI_CHAT_IMAGES = 4;

export interface AiChatLastMessageSummary {
  id: string;
  senderRole: AiMessageSenderRole;
  type: AiMessageType;
  content: string;
  previewText: string;
  status: AiMessageStatus;
  createdAt: string;
}

export interface AiConversationSummary {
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

export interface AiChatMessage {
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
  deliveryStatus?: MessageDeliveryStatus;
  localErrorMessage?: string | null;
}

export interface PaginatedAiMessages {
  items: AiChatMessage[];
  hasMore: boolean;
  nextBeforeId: string | null;
}

export interface AiMediaItem {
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

export interface PaginatedAiMedia {
  items: AiMediaItem[];
  counts: {
    all: number;
    image: number;
    audio: number;
    post: number;
  };
  meta: PaginationMeta;
}

export interface SendAiChatPayload {
  type: AiMessageType;
  content?: string;
  attachments?: MessageAttachment[];
  sharedPostId?: string;
  sharedPostUrl?: string;
  replyToMessageId?: string;
  clientMessageId?: string;
}

export interface AiChatSendAckResponse {
  conversationId: string;
  userMessage: AiChatMessage;
  streamId: string;
}

export interface AiChatRetryAckResponse {
  conversationId: string;
  streamId: string;
}

export interface AiStreamStartEvent {
  conversationId: string;
  streamId: string;
  userMessageId: string;
  createdAt: string;
}

export interface AiStreamDeltaEvent {
  conversationId: string;
  streamId: string;
  delta: string;
  seq: number;
}

export interface AiStreamEndEvent {
  conversationId: string;
  streamId: string;
  userMessageId: string;
  message: AiChatMessage | null;
  stopped: boolean;
  blockedBySafety?: boolean;
}

export interface AiStreamErrorEvent {
  conversationId: string;
  streamId: string;
  userMessageId: string;
  errorMessage: string;
  retryable: boolean;
}

export interface AiStreamUiState {
  phase: 'IDLE' | 'THINKING' | 'STREAMING' | 'ERROR';
  streamId: string | null;
  userMessageId: string | null;
  text: string;
  lastSeq: number;
  errorMessage: string | null;
  retryable: boolean;
}
