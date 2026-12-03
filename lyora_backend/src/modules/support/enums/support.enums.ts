// TODO: Add specialized sub-workflows for new support request categories when implemented.
export enum SupportRequestCategory {
  ACCOUNT_SUPPORT = 'ACCOUNT_SUPPORT',
  CONTENT_MODERATION = 'CONTENT_MODERATION',
  TECHNICAL_ISSUE = 'TECHNICAL_ISSUE',
  GENERAL_INQUIRY = 'GENERAL_INQUIRY',
}

export enum SupportRequestStatus {
  PENDING = 'PENDING',
  IN_PROGRESS = 'IN_PROGRESS',
  RESOLVED = 'RESOLVED',
  CLOSED = 'CLOSED',
}

export enum SupportConversationType {
  SUPPORT = 'SUPPORT',
  ADMIN_OUTREACH = 'ADMIN_OUTREACH',
  ADMIN_DIRECT = 'ADMIN_DIRECT',
}

export enum SupportConversationStatus {
  ACTIVE = 'ACTIVE',
  CLOSED = 'CLOSED',
}

export enum SupportConversationMemberRole {
  CLIENT = 'CLIENT',
  PRIMARY_ADMIN = 'PRIMARY_ADMIN',
  ADMIN_COLLABORATOR = 'ADMIN_COLLABORATOR',
}

export enum SupportHistoryAction {
  CREATED = 'CREATED',
  ACCEPTED = 'ACCEPTED',
  ADMIN_ADDED = 'ADMIN_ADDED',
  STATUS_CHANGED = 'STATUS_CHANGED',
  OUTREACH_INITIATED = 'OUTREACH_INITIATED',
  ADMIN_DIRECT_CREATED = 'ADMIN_DIRECT_CREATED',
}

export enum SupportRelatedEntityType {
  SUPPORT_REQUEST = 'SUPPORT_REQUEST',
  POST_APPEAL = 'POST_APPEAL',
}
