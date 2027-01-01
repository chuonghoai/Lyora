export const ROUTES = {
  CLIENT: {
    ROOT: '/',
    VIDEOS: '/videos',
    SEARCH: '/search',
    FRIENDS: '/friends',
    BLOCKED_USERS: '/blocked-users',
    WARNINGS: '/warnings',
    GROUPS: '/groups',
    GROUP_DETAIL: '/groups/:groupId',
    MESSAGES: '/messages',
    SUPPORT: '/support',
    HASHTAG_DETAIL: '/hashtag/:tag',
    POST_DETAIL: '/post/:postId',
    PROFILE: '/me',
    PROFILE_DETAIL: '/:userId',
  },
  ADMIN: {
    ROOT: '/admin',
    DASHBOARD: '/admin',
    USERS: '/admin/users',
    USER_DETAIL: '/admin/users/:userId',
    POSTS: '/admin/posts',
    POST_LIKES_LEADERBOARD: '/admin/posts/likes-leaderboard',
    GROUPS: '/admin/groups',
    GROUP_DETAIL: '/admin/groups/:groupId',
    REPORTS: '/admin/reports',
    SUPPORT: '/admin/support',
    MESSAGES: '/admin/messages',
    AI: '/admin/ai',
    ANALYTICS: '/admin/analytics',
    SETTINGS: '/admin/settings',
    PROFILE: '/admin/profile',
  },
  AUTH: {
    LOGIN: '/login',
    REGISTER: '/register',
    FORGOT_PASSWORD: '/forgot-password',
  },
} as const;

export function getAdminUserDetailPath(userId: string): string {
  return `/admin/users/${encodeURIComponent(userId.trim())}`;
}

export function getAdminPostDetailPath(postId: string): string {
  return `${ROUTES.ADMIN.POSTS}?postId=${encodeURIComponent(postId.trim())}`;
}

export function getAdminGroupDetailPath(groupId: string): string {
  return `/admin/groups/${encodeURIComponent(groupId.trim())}`;
}

export function getClientProfilePath(userId?: string, selfId?: string): string {
  const trimmed = userId?.trim();
  if (trimmed && trimmed !== 'me') {
    return `/${encodeURIComponent(trimmed)}`;
  }

  const normalizedSelfId = selfId?.trim();
  if (normalizedSelfId && normalizedSelfId !== 'me') {
    return `/${encodeURIComponent(normalizedSelfId)}`;
  }

  return ROUTES.CLIENT.PROFILE;
}

export function getClientPostDetailPath(postId: string): string {
  return `/post/${encodeURIComponent(postId.trim())}`;
}

export function getClientHashtagPath(tag: string): string {
  const clean = tag.replace(/^#+/, '').trim();
  return `/hashtag/${encodeURIComponent(clean)}`;
}

export function getClientGroupDetailPath(groupId: string): string {
  return `/groups/${encodeURIComponent(groupId.trim())}`;
}

const RESERVED_TOP_LEVEL_PATHS = new Set<string>([
  ROUTES.CLIENT.ROOT,
  ROUTES.CLIENT.VIDEOS,
  ROUTES.CLIENT.SEARCH,
  ROUTES.CLIENT.FRIENDS,
  ROUTES.CLIENT.BLOCKED_USERS,
  ROUTES.CLIENT.WARNINGS,
  ROUTES.CLIENT.GROUPS,
  ROUTES.CLIENT.MESSAGES,
  ROUTES.CLIENT.SUPPORT,
  ROUTES.ADMIN.ROOT,
  ROUTES.AUTH.LOGIN,
  ROUTES.AUTH.REGISTER,
  ROUTES.AUTH.FORGOT_PASSWORD,
]);

export function isClientProfilePathname(pathname: string): boolean {
  if (
    RESERVED_TOP_LEVEL_PATHS.has(pathname) ||
    pathname.startsWith(`${ROUTES.ADMIN.ROOT}/`) ||
    pathname === '/hashtag' ||
    pathname.startsWith('/hashtag/') ||
    pathname === '/post' ||
    pathname.startsWith('/post/') ||
    pathname === '/posts' ||
    pathname.startsWith('/posts/') ||
    pathname === '/groups' ||
    pathname.startsWith('/groups/')
  ) {
    return false;
  }
  return /^\/[^/]+$/.test(pathname) || /^\/profile(\/[^/]+)?$/.test(pathname);
}
