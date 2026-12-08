export enum PostVisibility {
  PUBLIC = 'PUBLIC',
  FRIENDS = 'FRIENDS',
  PRIVATE = 'PRIVATE',
}

export enum PostMediaType {
  IMAGE = 'IMAGE',
  VIDEO = 'VIDEO',
  AUDIO = 'AUDIO',
}

export enum PostReactionType {
  LIKE = 'LIKE',
  LOVE = 'LOVE',
  HAHA = 'HAHA',
  WOW = 'WOW',
  SAD = 'SAD',
  ANGRY = 'ANGRY',
}

export enum PostModerationStatus {
  ACTIVE = 'ACTIVE',
  HIDDEN = 'HIDDEN',
}

export enum PostAppealStatus {
  PENDING = 'PENDING',
  RESTORED = 'RESTORED',
  REJECTED = 'REJECTED',
}

export enum PostShareMode {
  FEED = 'FEED',
  LINK = 'LINK',
}

/** Trạng thái gắn chủ đề bằng AI (job nền) của bài viết. */
export enum PostTopicsStatus {
  PENDING = 'PENDING',
  DONE = 'DONE',
  SKIPPED = 'SKIPPED',
  FAILED = 'FAILED',
}

/** Phản hồi của người xem với một bài trên bảng tin. */
export enum PostFeedbackType {
  HIDE = 'HIDE',
}

export enum PostModerationReviewActionType {
  CREATE = 'CREATE',
  UPDATE = 'UPDATE',
  SHARE = 'SHARE',
}

export enum PostModerationReviewStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

export enum PostAiModerationSeverity {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
}

export enum PostAiViolationCategory {
  HATE_SPEECH = 'HATE_SPEECH',
  HARASSMENT = 'HARASSMENT',
  VIOLENCE = 'VIOLENCE',
  ADULT_CONTENT = 'ADULT_CONTENT',
  SPAM_COMMERCIAL = 'SPAM_COMMERCIAL',
  SCAM_MISINFO = 'SCAM_MISINFO',
  PRIVACY_DOXXING = 'PRIVACY_DOXXING',
  SAFETY_POLICY = 'SAFETY_POLICY',
  AI_UNAVAILABLE = 'AI_UNAVAILABLE',
  OTHER = 'OTHER',
}
