import type { PaginationMeta, UserRole } from '@/core';
import type { PostMediaItem, PostVisibility } from '@/features/posts';

export type MessageConversationScope = 'SOCIAL' | 'SUPPORT';
export type MessageType = 'TEXT' | 'IMAGE' | 'VIDEO' | 'AUDIO' | 'POST';
export type ConversationMediaFilter = 'ALL' | 'IMAGE' | 'VIDEO' | 'AUDIO' | 'POST';

export interface MessageAttachment {
  id: string;
  type: 'IMAGE' | 'VIDEO' | 'AUDIO';
  url: string;
  thumbnailUrl?: string | null;
  fileName?: string | null;
  mimeType?: string | null;
  size?: number | null;
  duration?: number | null;
}

export interface MessageSenderSummary {
  id: string;
  fullName: string;
  avatarUrl: string | null;
  role: UserRole;
  isOnline: boolean;
}

export interface MessageSharedPostPreview {
  id: string;
  isUnavailable?: boolean;
  content?: string;
  visibility?: PostVisibility;
  moderationStatus?: 'ACTIVE' | 'HIDDEN';
  createdAt?: string;
  author?: {
    id: string;
    fullName: string;
    avatarUrl: string | null;
  } | null;
  media?: PostMediaItem[];
}

export interface ChatMessage {
  id: string;
  scope: MessageConversationScope;
  conversationId: string;
  senderId: string;
  sender: MessageSenderSummary;
  type: MessageType;
  content: string;
  attachments: MessageAttachment[];
  sharedPostId: string | null;
  sharedPostUrl: string | null;
  sharedPost: MessageSharedPostPreview | null;
  clientMessageId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedMessages {
  items: ChatMessage[];
  hasMore: boolean;
  nextBeforeId: string | null;
}

export interface ConversationMediaItem {
  id: string;
  messageId: string;
  type: 'IMAGE' | 'VIDEO' | 'AUDIO' | 'POST';
  url: string | null;
  thumbnailUrl: string | null;
  fileName: string | null;
  mimeType: string | null;
  size: number | null;
  duration: number | null;
  sharedPost: MessageSharedPostPreview | null;
  createdAt: string;
  senderId: string;
  senderName: string;
}

export interface PaginatedConversationMedia {
  items: ConversationMediaItem[];
  counts: {
    all: number;
    image: number;
    video: number;
    audio: number;
    post: number;
  };
  meta: PaginationMeta;
}

export interface LastMessageSummary {
  id: string;
  type: MessageType;
  content: string;
  previewText: string;
  senderId: string;
  senderName: string;
  createdAt: string;
}

export interface TypingUserEvent {
  scope: MessageConversationScope;
  conversationId: string;
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  isTyping: boolean;
}

export interface SendMessageRealtimePayload {
  scope: MessageConversationScope;
  conversationId: string;
  type: MessageType;
  content?: string;
  attachments?: MessageAttachment[];
  sharedPostId?: string;
  sharedPostUrl?: string;
  clientMessageId?: string;
}

export interface GetMessagesParams {
  beforeId?: string;
  limit?: number;
}

export interface GetConversationMediaParams {
  type?: ConversationMediaFilter;
  page?: number;
  limit?: number;
}
