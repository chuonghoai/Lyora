import type { PaginationMeta, UserRole } from '@/core';
import type { LastMessageSummary } from '@/features/messages/types/message.types';

export type SupportRequestCategory =
  | 'ACCOUNT_SUPPORT'
  | 'CONTENT_MODERATION'
  | 'TECHNICAL_ISSUE'
  | 'GENERAL_INQUIRY';

export type SupportRequestStatus =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'CLOSED';

export type SupportConversationType =
  | 'SUPPORT'
  | 'ADMIN_OUTREACH'
  | 'ADMIN_DIRECT'
  | 'ADMIN_GROUP';

export type SupportConversationAudience = 'CLIENT' | 'ADMIN';

export type SupportConversationStatus = 'ACTIVE' | 'CLOSED';

export type SupportConversationMemberRole =
  | 'CLIENT'
  | 'PRIMARY_ADMIN'
  | 'ADMIN_COLLABORATOR';

export type SupportHistoryAction =
  | 'CREATED'
  | 'ACCEPTED'
  | 'ADMIN_ADDED'
  | 'ADMIN_REMOVED'
  | 'STATUS_CHANGED'
  | 'OUTREACH_INITIATED'
  | 'ADMIN_DIRECT_CREATED'
  | 'ADMIN_GROUP_CREATED'
  | 'ADMIN_GROUP_UPDATED'
  | 'ADMIN_GROUP_MEMBER_LEFT'
  | 'ADMIN_GROUP_OWNER_TRANSFERRED'
  | 'ADMIN_GROUP_DISSOLVED'
  | 'CONVERSATION_LOCKED'
  | 'CONVERSATION_UNLOCKED';

export type SupportRelatedEntityType = 'SUPPORT_REQUEST' | 'POST_APPEAL';

export interface SupportUserSummary {
  id: string;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  role: UserRole;
  isOnline: boolean;
}

export interface SupportConversationMember {
  id: string;
  conversationId: string;
  userId: string;
  memberRole: SupportConversationMemberRole;
  joinedAt: string;
  addedBy: string | null;
  leftAt: string | null;
  isActive: boolean;
  user: SupportUserSummary | null;
}

export interface SupportHistoryItem {
  id: string;
  requestId: string | null;
  conversationId: string | null;
  actorId: string | null;
  action: SupportHistoryAction;
  detail: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actor: SupportUserSummary | null;
}

export interface SupportRequestAttachment {
  id: string;
  type: 'IMAGE' | 'VIDEO';
  url: string;
  fileName?: string | null;
  mimeType?: string | null;
  size?: number | null;
}

export interface SupportRequestSummaryRef {
  id: string;
  title: string;
  description: string;
  attachments?: SupportRequestAttachment[];
  category: SupportRequestCategory;
  status: SupportRequestStatus;
  acceptedAt: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  createdAt: string;
}

export interface SupportConversationMediaItem {
  id: string;
  type: 'IMAGE' | 'VIDEO';
  url: string;
  thumbnailUrl: string | null;
  fileName: string | null;
  createdAt: string;
  senderName: string | null;
}

export interface SupportConversationSummary {
  id: string;
  type: SupportConversationType;
  subject: string;
  avatarUrl: string | null;
  status: SupportConversationStatus;
  clientId: string | null;
  relatedEntityType: SupportRelatedEntityType | null;
  relatedEntityId: string | null;
  createdBy: string | null;
  primaryAdminId: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
  client: SupportUserSummary | null;
  primaryAdmin: SupportUserSummary | null;
  members: SupportConversationMember[];
  requestId: string | null;
  activeRequestCount: number;
  totalRequestCount: number;
  canSendMessage: boolean;
  isLocked: boolean;
  lockReason: string | null;
  lastMessage?: LastMessageSummary | null;
}

export interface SupportConversationDetail extends SupportConversationSummary {
  histories: SupportHistoryItem[];
  request: SupportRequestSummaryRef | null;
  requests: SupportRequestSummaryRef[];
  mediaItems: SupportConversationMediaItem[];
}

export interface SupportRequestConversationRef {
  id: string;
  type: SupportConversationType;
  subject: string;
  status: SupportConversationStatus;
  memberCount: number;
}

export interface SupportRequestItem {
  id: string;
  clientId: string;
  title: string;
  description: string;
  attachments?: SupportRequestAttachment[];
  category: SupportRequestCategory;
  status: SupportRequestStatus;
  primaryAdminId: string | null;
  conversationId: string | null;
  acceptedAt: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
  client: SupportUserSummary | null;
  primaryAdmin: SupportUserSummary | null;
  conversation: SupportRequestConversationRef | null;
}

export interface SupportRequestDetail extends SupportRequestItem {
  members: SupportConversationMember[];
  histories: SupportHistoryItem[];
}

export interface AdminSupportStats {
  total: number;
  pending: number;
  inProgress: number;
  resolved: number;
  closed: number;
  assignedToMe: number;
}

export interface AdminSupportPendingCountResponse {
  pendingCount: number;
  stats: AdminSupportStats;
}

export interface CreateSupportRequestPayload {
  title: string;
  description: string;
  category: SupportRequestCategory;
  attachments?: SupportRequestAttachment[];
}

export interface ClientSupportRequestsQueryParams {
  page?: number;
  limit?: number;
  status?: SupportRequestStatus | 'ALL';
  category?: SupportRequestCategory | 'ALL';
  search?: string;
}

export interface ClientSupportConversationsQueryParams {
  page?: number;
  limit?: number;
  type?: SupportConversationType | 'ALL';
  status?: SupportConversationStatus | 'ALL';
  search?: string;
}

export type AdminSupportRequestsScope = 'ALL' | 'MINE';

export interface AdminSupportRequestsQueryParams {
  page?: number;
  limit?: number;
  scope?: AdminSupportRequestsScope;
  status?: SupportRequestStatus | 'ALL';
  category?: SupportRequestCategory | 'ALL';
  search?: string;
}

export interface AdminSupportConversationsQueryParams {
  page?: number;
  limit?: number;
  audience?: SupportConversationAudience;
  type?: SupportConversationType | 'ALL';
  status?: SupportConversationStatus | 'ALL';
  search?: string;
}

export interface AdminSearchAdminsQueryParams {
  search?: string;
  excludeConversationId?: string;
  limit?: number;
}

export interface UpdateSupportRequestStatusPayload {
  requestId: string;
  status: SupportRequestStatus;
  note?: string;
}

export interface AddSupportMemberPayload {
  conversationId: string;
  adminId: string;
}

export interface RemoveSupportMemberPayload {
  conversationId: string;
  adminId: string;
}

export interface CreateAdminDirectConversationPayload {
  targetAdminId: string;
  subject?: string;
}

export interface CreateAdminGroupConversationPayload {
  subject: string;
  memberIds: string[];
}

export interface UpdateAdminGroupSubjectPayload {
  conversationId: string;
  subject: string;
  avatarUrl?: string | null;
}

export interface TransferAdminGroupOwnerPayload {
  conversationId: string;
  newOwnerId: string;
}

export interface LeaveAdminGroupResponse {
  conversationId: string;
  left: boolean;
}

export interface DissolveAdminGroupResponse {
  conversationId: string;
  dissolved: boolean;
}

export interface UploadAdminGroupAvatarResponse {
  url: string;
  publicId: string;
  format: string;
  size: number;
}

export interface PaginatedSupportResult<T> {
  items: T[];
  meta: PaginationMeta;
}
