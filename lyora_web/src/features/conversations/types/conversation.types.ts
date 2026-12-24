import type { LastMessageSummary } from '@/features/messages/types/message.types';

export type ConversationType = 'DIRECT' | 'GROUP';
export type ConversationMemberRole = 'OWNER' | 'MEMBER';

export interface ConversationParticipant {
  id: string;
  fullName: string;
  avatarUrl: string | null;
  isOnline: boolean;
}

export interface ConversationMember {
  id: string;
  userId: string;
  role: ConversationMemberRole;
  joinedAt: string;
  user: ConversationParticipant;
  isBlockedByMe?: boolean;
  isBlockedByPartner?: boolean;
}

export interface ConversationSummary {
  id: string;
  type: ConversationType;
  title: string;
  avatarUrl: string | null;
  memberCount: number;
  directParticipant?: ConversationParticipant | null;
  lastMessage?: LastMessageSummary | null;
  isBlockedByMe?: boolean;
  isBlockedByPartner?: boolean;
  canSendMessage?: boolean;
  blockReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationDetail {
  id: string;
  type: ConversationType;
  title: string;
  avatarUrl: string | null;
  directUserKey?: string | null;
  creatorId?: string | null;
  isBlockedByMe?: boolean;
  isBlockedByPartner?: boolean;
  canSendMessage?: boolean;
  blockReason?: string | null;
  createdAt: string;
  updatedAt: string;
  members: ConversationMember[];
}

export interface CreateDirectConversationPayload {
  targetUserId: string;
}

export interface CreateGroupConversationPayload {
  title: string;
  memberIds: string[];
  idempotencyKey?: string;
}

export interface UpdateGroupTitlePayload {
  conversationId: string;
  title?: string;
  avatarUrl?: string | null;
}

export interface UploadGroupAvatarResponse {
  url: string;
  publicId?: string;
  format?: string;
  width?: number;
  height?: number;
  bytes?: number;
}

export interface AddGroupMembersPayload {
  conversationId: string;
  memberIds: string[];
}

export interface RemoveGroupMemberPayload {
  conversationId: string;
  userId: string;
}

export interface TransferGroupOwnershipPayload {
  conversationId: string;
  newOwnerId: string;
}

export interface LeaveGroupPayload {
  conversationId: string;
  newOwnerId?: string;
}

export interface DissolveGroupPayload {
  conversationId: string;
}

export interface GroupActionResponse {
  success: boolean;
  message: string;
}

export interface ConversationQueryParams {
  page?: number;
  limit?: number;
  type?: ConversationType;
  search?: string;
}
