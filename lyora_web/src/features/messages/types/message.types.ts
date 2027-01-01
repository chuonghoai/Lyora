import type { PaginationMeta, UserRole } from '@/core';
import type { PostMediaItem, PostVisibility } from '@/features/posts';

export type MessageConversationScope = 'SOCIAL' | 'SUPPORT';
export type MessageType = 'TEXT' | 'IMAGE' | 'VIDEO' | 'AUDIO' | 'FILE' | 'POST' | 'SYSTEM';
export type MessageReactionType =
  | 'LIKE'
  | 'LOVE'
  | 'HAHA'
  | 'WOW'
  | 'SAD'
  | 'ANGRY';
export type ConversationMediaFilter = 'ALL' | 'IMAGE' | 'VIDEO' | 'AUDIO' | 'FILE' | 'POST';
export type MessageDeliveryStatus = 'SENDING' | 'SENT' | 'FAILED';
export type ChatConversationTypeTag =
  | 'DIRECT'
  | 'GROUP'
  | 'SUPPORT'
  | 'ADMIN_OUTREACH'
  | 'ADMIN_DIRECT'
  | 'ADMIN_GROUP';

export interface MessageReplyPreview {
  id: string;
  senderId: string;
  senderName: string;
  type: MessageType;
  content: string;
  previewText: string;
  attachments?: MessageAttachment[];
  sharedPost?: MessageSharedPostPreview | null;
  isDeleted?: boolean;
  isRecalled?: boolean;
}

export interface MessageAttachment {
  id: string;
  type: 'IMAGE' | 'VIDEO' | 'AUDIO' | 'FILE';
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

export type MessageReactionBreakdown = Record<MessageReactionType, number>;

export interface MessageReactorSummary {
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  role: UserRole;
  totalCount: number;
  lastReactionType: MessageReactionType;
  lastReactedAt: string;
  breakdown: Partial<Record<MessageReactionType, number>>;
}

export interface MessageReactionSummary {
  totalCount: number;
  breakdown: MessageReactionBreakdown;
  topTypes: MessageReactionType[];
  reactors: MessageReactorSummary[];
}

export interface MessageReactionUpdatedEvent {
  scope: MessageConversationScope;
  conversationId: string;
  messageId: string;
  actorId: string;
  actorName: string;
  action: 'ADD' | 'REMOVE';
  reactionType: MessageReactionType | null;
  reactions: MessageReactionSummary;
}

export interface ReactMessageRealtimePayload {
  messageId: string;
  type: MessageReactionType;
}

export interface RemoveMessageReactionRealtimePayload {
  messageId: string;
  type?: MessageReactionType;
}

export interface ChatMessage {
  id: string;
  scope: MessageConversationScope;
  conversationId: string;
  conversationType?: ChatConversationTypeTag;
  senderId: string;
  sender: MessageSenderSummary;
  type: MessageType;
  content: string;
  attachments: MessageAttachment[];
  sharedPostId: string | null;
  sharedPostUrl: string | null;
  sharedPost: MessageSharedPostPreview | null;
  replyToMessageId?: string | null;
  replyTo?: MessageReplyPreview | null;
  reactions?: MessageReactionSummary;
  clientMessageId: string | null;
  isRecalled?: boolean;
  recalledAt?: string | null;
  createdAt: string;
  updatedAt: string;
  deliveryStatus?: MessageDeliveryStatus;
  localErrorMessage?: string | null;
  isAiAssistant?: boolean;
  aiStatus?: 'COMPLETED' | 'STOPPED' | 'ERROR';
}

export interface PaginatedMessages {
  items: ChatMessage[];
  hasMore: boolean;
  nextBeforeId: string | null;
}

export interface ConversationMediaItem {
  id: string;
  messageId: string;
  type: 'IMAGE' | 'VIDEO' | 'AUDIO' | 'FILE' | 'POST';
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
  senderAvatarUrl?: string | null;
}

export interface PaginatedConversationMedia {
  items: ConversationMediaItem[];
  counts: {
    all: number;
    image: number;
    video: number;
    audio: number;
    file?: number;
    post: number;
  };
  meta: PaginationMeta;
}

export interface MessageRecalledEvent {
  scope: MessageConversationScope;
  conversationId: string;
  messageId: string;
  recalledBy: string;
  recalledAt: string;
}

export interface PaginatedMessageSearch {
  items: ChatMessage[];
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
  replyToMessageId?: string;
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

export interface MessageUnreadSummary {
  total: number;
  socialTotal: number;
  direct: number;
  group: number;
  supportClient: number;
  supportAdmin: number;
  byConversation: Record<string, number>;
}

export interface MessageReadEvent {
  scope: MessageConversationScope;
  conversationId: string;
  conversationType?: ChatConversationTypeTag;
  userId: string;
  readAt: string;
}

export type MessageSummaryScope = 'UNREAD' | 'LAST_24H';

export interface MessageSummaryParticipant {
  senderName: string;
  summary: string;
}

export interface ConversationMessageSummary {
  id: string;
  conversationId: string;
  ownerId: string;
  anchorMessageId: string | null;
  anchorMessageCreatedAt: string;
  fromMessageId: string | null;
  fromMessageCreatedAt: string;
  messageCount: number;
  summaryScope: MessageSummaryScope;
  title: string;
  overview: string;
  keyPoints: string[];
  actionItems: string[];
  participantsSummary: MessageSummaryParticipant[];
  modelName: string | null;
  createdAt: string;
}

export interface CreateConversationSummaryPayload {
  anchorMessageId?: string;
}

export interface ConversationUpdatedEvent {
  scope: MessageConversationScope;
  conversationId: string;
  title?: string;
  avatarUrl?: string | null;
  updatedAt?: string;
  lastMessage?: LastMessageSummary | null;
}

export interface ConversationRemovedEvent {
  scope: MessageConversationScope;
  conversationId: string;
  conversationTitle?: string;
  reason?: 'KICKED' | 'BANNED' | 'DISSOLVED';
  actorId?: string;
}
