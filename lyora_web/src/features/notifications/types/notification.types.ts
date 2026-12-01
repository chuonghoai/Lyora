export type NotificationKind =
  | "FRIEND_REQUEST"
  | "FRIEND_REQUEST_ACCEPTED"
  | "POST_HIDDEN"
  | "POST_RESTORED"
  | "POST_REMOVED"
  | "COMMENT_REMOVED"
  | "POST_APPEAL_SUBMITTED"
  | "POST_APPEAL_REJECTED"
  | "POST_VIOLATION_FLAGGED"
  | "AVATAR_VIOLATION_FLAGGED"
  | "COVER_VIOLATION_FLAGGED"
  | "POST_REACTED"
  | "POST_COMMENTED"
  | "COMMENT_REPLIED"
  | "COMMENT_REACTED"
  | "POST_SHARED";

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
