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
