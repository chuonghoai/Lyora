import { PaginationMetaDto } from '../../../common/dto/api-response.dto';
import { LastMessageSummary } from '../../messages/interfaces/message.interface';
import { ConversationMemberRole } from '../enums/conversation-member-role.enum';
import { ConversationType } from '../enums/conversation-type.enum';

export class ConversationUserSummaryDto {
  id: string;
  fullName: string;
  avatarUrl: string | null;
  isOnline: boolean;
}

export class ConversationMemberDto {
  id: string;
  userId: string;
  role: ConversationMemberRole;
  joinedAt: Date;
  user: ConversationUserSummaryDto;
  isBlockedByMe?: boolean;
  isBlockedByPartner?: boolean;
}

export class ConversationSummaryDto {
  id: string;
  type: ConversationType;
  title: string;
  avatarUrl: string | null;
  memberCount: number;
  directParticipant?: ConversationUserSummaryDto | null;
  lastMessage?: LastMessageSummary | null;
  isBlockedByMe?: boolean;
  isBlockedByPartner?: boolean;
  canSendMessage?: boolean;
  blockReason?: string | null;
  aiSummaryEnabled?: boolean;
  aiSummaryFeatureEnabled?: boolean;
  aiSummaryPendingAction?: 'ENABLE' | 'DISABLE' | null;
  aiSummaryRequestedById?: string | null;
  aiSummaryRequestedByName?: string | null;
  aiSummaryRequestedAt?: string | null;
  requireJoinApproval?: boolean;
  pendingJoinRequestsCount?: number;
  createdAt: Date;
  updatedAt: Date;
}

export class ConversationDetailDto {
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
  aiSummaryEnabled?: boolean;
  aiSummaryFeatureEnabled?: boolean;
  aiSummaryPendingAction?: 'ENABLE' | 'DISABLE' | null;
  aiSummaryRequestedById?: string | null;
  aiSummaryRequestedByName?: string | null;
  aiSummaryRequestedAt?: string | null;
  requireJoinApproval?: boolean;
  pendingJoinRequestsCount?: number;
  createdAt: Date;
  updatedAt: Date;
  members: ConversationMemberDto[];
}

export class PaginatedConversationsDto {
  items: ConversationSummaryDto[];
  meta: PaginationMetaDto;
}
