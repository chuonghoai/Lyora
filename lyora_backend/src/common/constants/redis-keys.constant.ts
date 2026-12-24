export const REDIS_KEYS = {
  tokenBlacklist: (token: string): string => `blacklist:token:${token}`,
  userSession: (userId: string, sessionId: string): string =>
    `session:${userId}:${sessionId}`,
  userSessionIndex: (userId: string): string => `user:sessions:${userId}`,
  userSessionHistory: (userId: string): string =>
    `user:sessions:history:${userId}`,
  revokedSession: (sessionId: string): string => `session:revoked:${sessionId}`,
  otp: (action: string, identifier: string): string =>
    `otp:${action}:${identifier}`,
  otpAttempts: (action: string, identifier: string): string =>
    `otp:attempts:${action}:${identifier}`,
  otpCooldown: (action: string, identifier: string): string =>
    `cooldown:otp:${action}:${identifier}`,
  resetPasswordToken: (email: string): string => `reset_token:${email}`,
  aiDailyQuota: (userId: string, dateKey: string): string =>
    `ai:quota:${userId}:${dateKey}`,
  feedSnapshot: (userId: string, scope: string): string =>
    `feed:ranked:${scope}:${userId}`,
  feedSeen: (userId: string): string => `feed:seen:${userId}`,
  postTaggingLock: (): string => 'lock:post-tagging',
  postAiBlockToken: (token: string): string => `post:ai:block:${token}`,
  aiRuntimeSettings: (): string => 'ai:settings:global',
  contentLimits: (): string => 'system:content-limits:global',
  trendingHashtags: (limit: number): string => `hashtags:trending:${limit}`,
  friendSuggestionsSnapshot: (
    userId: string,
    mode: string,
    radiusKm: number,
  ): string => `friends:suggestions:${mode}:${radiusKm}:${userId}`,
  friendSuggestionsInvalidatedAt: (userId: string): string =>
    `friends:suggestions:inv:${userId}`,
  friendProfileTaggingLock: (): string => 'lock:friend-profile-tagging',
} as const;

export const REDIS_TTL = {
  OTP_SECONDS: 300,
  OTP_COOLDOWN_SECONDS: 60,
  MAX_OTP_ATTEMPTS: 5,
  RESET_PASSWORD_TOKEN_SECONDS: 300,
  DEFAULT_ACCESS_TOKEN_SECONDS: 7 * 24 * 3600,
  DEFAULT_REFRESH_TOKEN_SECONDS: 30 * 24 * 3600,
  /** Thời gian giữ một phiên đã kết thúc trong lịch sử. */
  SESSION_HISTORY_RETENTION_SECONDS: 30 * 24 * 3600,
  /** TTL của cả hash lịch sử: đủ dài để còn thấy phiên hết hạn tự nhiên (30 ngày) + thời gian lưu. */
  SESSION_HISTORY_KEY_SECONDS: 60 * 24 * 3600,
  AI_DAILY_QUOTA_SECONDS: 24 * 3600,
  FEED_SNAPSHOT_SECONDS: 10 * 60,
  FEED_SEEN_SECONDS: 3 * 24 * 3600,
  POST_TAGGING_LOCK_SECONDS: 110,
  POST_AI_BLOCK_TOKEN_SECONDS: 30 * 60,
  AI_RUNTIME_SETTINGS_SECONDS: 60,
  CONTENT_LIMITS_SECONDS: 5 * 60,
  TRENDING_HASHTAGS_SECONDS: 180,
  FRIEND_SUGGESTIONS_SNAPSHOT_SECONDS: 10 * 60,
  FRIEND_SUGGESTIONS_INVALIDATION_SECONDS: 15 * 60,
  FRIEND_PROFILE_TAGGING_LOCK_SECONDS: 110,
} as const;
