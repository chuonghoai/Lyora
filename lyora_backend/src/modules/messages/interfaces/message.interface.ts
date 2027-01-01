import { PaginationMetaDto } from '../../../common/dto/api-response.dto';
import { UserRole } from '../../../common/enums/role.enum';
import {
  PostModerationStatus,
  PostVisibility,
} from '../../posts/enums/post.enums';
import { PostMediaItem } from '../../posts/interfaces/post-media.interface';
import {
  MessageConversationScope,
  MessageReactionType,
  MessageType,
} from '../enums/message.enums';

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
  moderationStatus?: PostModerationStatus;
  createdAt?: string;
  author?: {
    id: string;
    fullName: string;
    avatarUrl: string | null;
  } | null;
  media?: PostMediaItem[];
}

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

export interface MessageReactionUpdatedPayload {
  scope: MessageConversationScope;
  conversationId: string;
  messageId: string;
  actorId: string;
  actorName: string;
  action: 'ADD' | 'REMOVE';
  reactionType: MessageReactionType | null;
  reactions: MessageReactionSummary;
}

export interface MessageResponse {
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
  replyToMessageId: string | null;
  replyTo: MessageReplyPreview | null;
  reactions?: MessageReactionSummary;
  clientMessageId: string | null;
  isRecalled?: boolean;
  recalledAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MessageRecalledPayload {
  scope: MessageConversationScope;
  conversationId: string;
  messageId: string;
  recalledBy: string;
  recalledAt: string;
}

export interface PaginatedMessageSearchResponse {
  items: MessageResponse[];
  meta: PaginationMetaDto;
}

export interface PaginatedMessagesResponse {
  items: MessageResponse[];
  hasMore: boolean;
  nextBeforeId: string | null;
}

export interface ConversationMediaItemResponse {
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
  senderAvatarUrl: string | null;
}

export interface PaginatedConversationMediaResponse {
  items: ConversationMediaItemResponse[];
  counts: {
    all: number;
    image: number;
    video: number;
    audio: number;
    file?: number;
    post: number;
  };
  meta: PaginationMetaDto;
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

export interface MessageTypingPayload {
  scope: MessageConversationScope;
  conversationId: string;
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  isTyping: boolean;
}

export interface MessageUnreadSummaryResponse {
  total: number;
  socialTotal: number;
  direct: number;
  group: number;
  supportClient: number;
  supportAdmin: number;
  byConversation: Record<string, number>;
}

export interface MessageReadEventPayload {
  scope: MessageConversationScope;
  conversationId: string;
  conversationType?: ChatConversationTypeTag;
  userId: string;
  readAt: string;
}

export interface ConversationUpdatedPayload {
  scope: MessageConversationScope;
  conversationId: string;
  title: string;
  avatarUrl: string | null;
  updatedAt: string;
}
