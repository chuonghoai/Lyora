export type NotificationKind =
  | "FRIEND_REQUEST"
  | "FRIEND_REQUEST_ACCEPTED"
  | "POST_HIDDEN"
  | "POST_RESTORED"
  | "POST_REMOVED"
  | "COMMENT_REMOVED"
  | "POST_APPEAL_SUBMITTED"
  | "POST_APPEAL_REJECTED"
  | "POST_AI_REVIEW_SUBMITTED"
  | "POST_AI_REVIEW_APPROVED"
  | "POST_AI_REVIEW_REJECTED"
  | "POST_VIOLATION_FLAGGED"
  | "AVATAR_VIOLATION_FLAGGED"
  | "COVER_VIOLATION_FLAGGED"
  | "POST_REACTED"
  | "POST_COMMENTED"
  | "COMMENT_REPLIED"
  | "COMMENT_REACTED"
  | "POST_SHARED"
  | "POST_MENTIONED"
  | "COMMENT_MENTIONED"
  | "SYSTEM_ANNOUNCEMENT"
  | "SUPPORT_REQUEST_CREATED"
  | "SUPPORT_REQUEST_ACCEPTED"
  | "SUPPORT_ADMIN_ADDED"
  | "SUPPORT_ADMIN_REMOVED"
  | "SUPPORT_ADMIN_ASSIGNED"
  | "SUPPORT_OUTREACH_INITIATED"
  | "GROUP_JOIN_REQUEST"
  | "GROUP_JOIN_APPROVED"
  | "GROUP_JOIN_REJECTED"
  | "GROUP_INVITATION"
  | "GROUP_POST_PENDING"
  | "GROUP_POST_APPROVED"
  | "GROUP_POST_REJECTED"
  | "GROUP_ROLE_UPDATED"
  | "GROUP_MEMBER_REMOVED"
  | "GROUP_LOCKED"
  | "GROUP_UNLOCKED"
  | "GROUP_REMOVED"
  | "GROUP_VIOLATION_FLAGGED"
  | "GROUP_AVATAR_VIOLATION_FLAGGED"
  | "GROUP_COVER_VIOLATION_FLAGGED"
  | "REPORT_RESOLVED"
  | "REPORT_DISMISSED"
  | "ACCOUNT_WARNED"
  | "ACCOUNT_APPEAL_APPROVED"
  | "REPORT_SUBMITTED"
  | "ACCOUNT_APPEAL_SUBMITTED"
  | "FOLLOWED_USER_POST"
  | "GROUP_CHAT_JOIN_REQUEST"
  | "GROUP_CHAT_BLOCKED_INVITE"
  | "GROUP_CHAT_BLOCKED_MEMBER_ADDED";

export type NotificationReadStatusFilter = "ALL" | "UNREAD" | "READ";

export interface NotificationsListQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: NotificationReadStatusFilter;
}

export interface NotificationsListMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  unreadCount: number;
}

export interface PaginatedNotificationsResponse {
  items: AppNotification[];
  meta: NotificationsListMeta;
}

export interface AdminNotificationRouteResolution {
  targetPath: string | null;
  isSystemFixed: boolean;
  destinationLabel: string | null;
}

export interface AppNotification {
  id: string;
  actorId: string;
  type: NotificationKind;
  title: string;
  description: string;
  targetPath: string | null;
  isRead: boolean;
  createdAt: string;
  actor: NotificationActor | null;
}

export interface NotificationActor {
  id: string;
  fullName: string;
  avatarUrl: string | null;
}
