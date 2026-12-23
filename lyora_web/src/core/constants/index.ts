export const CORE_CONSTANTS = {
  APP_NAME: "Lyora",
  DEFAULT_PAGE_SIZE: 10,
  MAX_PAGE_SIZE: 100,
  DATE_FORMAT: "DD/MM/YYYY",
  STORAGE_KEYS: {
    TOKEN: "lyora_token",
    REFRESH_TOKEN: "lyora_refresh_token",
    USER: "lyora_user_profile",
  },
  API_ENDPOINTS: {
    HEALTH: "/health",
    AUTH_LOGIN: "/auth/login",
    AUTH_REGISTER: "/auth/register",
    AUTH_REGISTER_SEND_OTP: "/auth/register/send-otp",
    AUTH_FORGOT_PASSWORD_SEND_OTP: "/auth/forgot-password/send-otp",
    AUTH_FORGOT_PASSWORD_VERIFY_OTP: "/auth/forgot-password/verify-otp",
    AUTH_FORGOT_PASSWORD_RESET: "/auth/forgot-password/reset",
    AUTH_REFRESH: "/auth/refresh",
    AUTH_LOGOUT: "/auth/logout",
    AUTH_ME: "/auth/me",
    AUTH_CHANGE_PASSWORD: "/auth/change-password",
    AUTH_SESSIONS: "/auth/sessions",
    USERS: "/users",
    USERS_STATISTICS: "/users/statistics",
    POSTS: "/posts",
    POST_MODERATION_REVIEWS: "/posts/moderation-reviews",
    HASHTAGS: "/hashtags",
    ADMIN_POSTS: "/admin/posts",
    ADMIN_POSTS_STATISTICS: "/admin/posts/statistics",
    ADMIN_POSTS_TOP_LIKED: "/admin/posts/top-liked",
    ADMIN_POST_APPEALS: "/admin/posts/appeals",
    ADMIN_POST_MODERATION_REVIEWS: "/admin/posts/moderation-reviews",
    ADMIN_HASHTAGS: "/admin/hashtags",
    ADMIN_PLATFORM_ACTIVITY: "/admin/system/platform-activity",
    FRIENDS: "/friends",
    FRIENDS_MENTION_SUGGESTIONS: "/friends/mention-suggestions",
    BLOCKS: "/blocks",
    REPORTS: "/reports",
    ACCOUNT_APPEALS: "/account-appeals",
    ADMIN_REPORTS: "/admin/reports",
    ADMIN_ACCOUNT_APPEALS: "/admin/account-appeals",
    VIOLATION_WARNINGS: "/violation-warnings",
    GROUPS: "/groups",
    ADMIN_GROUPS: "/admin/groups",
    NOTIFICATIONS: "/notifications",
    CONVERSATIONS: "/conversations",
    MESSAGES: "/messages",
    AI_CHAT: "/ai-chat",
    ADMIN_AI: "/admin/ai",
    SUPPORT_REQUESTS: "/support/requests",
    SUPPORT_CONVERSATIONS: "/support/conversations",
    ADMIN_SUPPORT_REQUESTS: "/admin/support/requests",
    ADMIN_SUPPORT_CONVERSATIONS: "/admin/support/conversations",
    ADMIN_SUPPORT_ADMINS: "/admin/support/admins",
    ADMIN_SUPPORT_OUTREACH_APPEALS: "/admin/support/outreach/post-appeals",
  },
} as const;

export const SHARED_CONSTANTS = CORE_CONSTANTS;

export const ICON_SCALE_ANIMATION =
  "transition-colors " +
  "motion-safe:transition-[scale,color] motion-safe:duration-200 motion-safe:ease-out " +
  "motion-safe:group-hover:scale-[1.18] motion-safe:group-focus-visible:scale-[1.18] " +
  "motion-safe:active:scale-[0.94] motion-safe:group-active:scale-[0.94] " +
  "motion-reduce:scale-100 motion-reduce:transform-none motion-reduce:transition-none";
