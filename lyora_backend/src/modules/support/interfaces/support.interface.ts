import { PaginationMetaDto } from '../../../common/dto/api-response.dto';
import { UserRole } from '../../../common/enums/role.enum';
import { LastMessageSummary } from '../../messages/interfaces/message.interface';
import {
  SupportConversationMemberRole,
  SupportConversationStatus,
  SupportConversationType,
  SupportHistoryAction,
  SupportRelatedEntityType,
  SupportRequestCategory,
  SupportRequestStatus,
} from '../enums/support.enums';

export interface SupportUserSummary {
  id: string;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  role: UserRole;
  isOnline: boolean;
}

export interface SupportConversationMemberResponse {
  id: string;
  conversationId: string;
  userId: string;
  memberRole: SupportConversationMemberRole;
  joinedAt: Date;
  addedBy: string | null;
  leftAt: Date | null;
  isActive: boolean;
  user: SupportUserSummary | null;
}

export interface SupportHistoryItemResponse {
  id: string;
  requestId: string | null;
  conversationId: string | null;
  actorId: string | null;
  action: SupportHistoryAction;
  detail: string;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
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
  acceptedAt: Date | null;
  resolvedAt: Date | null;
  closedAt: Date | null;
  createdAt: Date;
}

export interface SupportConversationMediaItem {
  id: string;
  type: 'IMAGE' | 'VIDEO';
  url: string;
  thumbnailUrl: string | null;
  fileName: string | null;
  createdAt: Date;
  senderName: string | null;
}

export interface SupportConversationSummaryResponse {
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
  closedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  client: SupportUserSummary | null;
  primaryAdmin: SupportUserSummary | null;
  members: SupportConversationMemberResponse[];
  requestId: string | null;
  activeRequestCount: number;
  totalRequestCount: number;
  canSendMessage: boolean;
  isLocked: boolean;
  lockReason: string | null;
  lastMessage?: LastMessageSummary | null;
}

export interface SupportConversationDetailResponse extends SupportConversationSummaryResponse {
  histories: SupportHistoryItemResponse[];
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

export interface SupportRequestItemResponse {
  id: string;
  clientId: string;
  title: string;
  description: string;
  attachments?: SupportRequestAttachment[];
  category: SupportRequestCategory;
  status: SupportRequestStatus;
  primaryAdminId: string | null;
  conversationId: string | null;
  acceptedAt: Date | null;
  resolvedAt: Date | null;
  closedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  client: SupportUserSummary | null;
  primaryAdmin: SupportUserSummary | null;
  conversation: SupportRequestConversationRef | null;
}

export interface SupportRequestDetailResponse extends SupportRequestItemResponse {
  members: SupportConversationMemberResponse[];
  histories: SupportHistoryItemResponse[];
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

export interface PaginatedSupportResponse<T> {
  items: T[];
  meta: PaginationMetaDto;
}
