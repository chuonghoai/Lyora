import type { Page, Request, Route } from '@playwright/test';

export type MockUserRole = 'CLIENT' | 'ADMIN' | 'SUPER_ADMIN';

export interface MockUser {
  id: string;
  email: string;
  fullName: string;
  role: MockUserRole;
  phoneNumber?: string | null;
  bio?: string | null;
  location?: string | null;
  hometown?: string | null;
  workplace?: string | null;
  education?: string | null;
  website?: string | null;
  avatarUrl?: string | null;
  coverUrl?: string | null;
  isActive?: boolean;
  isOnline?: boolean;
  lockReason?: string | null;
  lockedAt?: string | null;
  createdAt?: string;
}

export interface MockPaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface ApiEnvelope<T = unknown> {
  success: boolean;
  message?: string;
  data: T;
  meta?: MockPaginationMeta | null;
  timestamp: string;
}

export interface RecordedApiRequest {
  method: string;
  url: string;
  pathname: string;
  search: string;
  searchParams: Record<string, string>;
  body: unknown;
  rawBody: string | null;
  headers: Record<string, string>;
  timestamp: number;
}

export interface SetupBaseApiMocksOptions {
  /** Whether to stub /socket.io HTTP polling & WebSocket connections. Defaults to true. */
  stubSocket?: boolean;
  /** Default user returned for GET /auth/me. */
  user?: Partial<MockUser>;
  /** Role used if user is not specified. Defaults to 'CLIENT'. */
  role?: MockUserRole;
  /** Optional custom handler run before built-in fallback mocks. Return true if handled. */
  customHandler?: (
    route: Route,
    request: RecordedApiRequest,
  ) => Promise<boolean> | boolean;
}

export interface BaseApiMocksHandle {
  requests: RecordedApiRequest[];
  getRequests: (
    matcher?: string | RegExp | ((req: RecordedApiRequest) => boolean),
  ) => RecordedApiRequest[];
  clearRequests: () => void;
  defaultUser: MockUser;
}

export interface SeedAuthStorageOptions {
  role: MockUserRole;
  token?: string;
  refreshToken?: string;
  user?: Partial<MockUser>;
}

export interface CollectedPageErrors {
  pageErrors: Error[];
  consoleErrors: string[];
  unhandledRejections: string[];
  clear: () => void;
}

export const API_PREFIXES = [
  '/health',
  '/auth',
  '/users',
  '/posts',
  '/friends',
  '/groups',
  '/conversations',
  '/messages',
  '/notifications',
  '/reports',
  '/support',
  '/admin',
  '/ai-chat',
  '/blocks',
  '/hashtags',
  '/system',
  '/account-appeals',
  '/violation-warnings',
] as const;

export const DEFAULT_PAGINATION_META: MockPaginationMeta = {
  page: 1,
  limit: 20,
  totalItems: 0,
  totalPages: 1,
  hasNextPage: false,
  hasPrevPage: false,
};

export function createMockUser(overrides: Partial<MockUser> = {}): MockUser {
  const role: MockUserRole = overrides.role ?? 'CLIENT';
  const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';
  return {
    id: overrides.id ?? (isAdmin ? 'mock-admin-id-001' : 'mock-client-id-001'),
    email: overrides.email ?? (isAdmin ? 'admin@lyora.test' : 'user@lyora.test'),
    fullName: overrides.fullName ?? (isAdmin ? 'Quản trị viên Lyora' : 'Người dùng Lyora'),
    role,
    phoneNumber: null,
    bio: null,
    location: null,
    hometown: null,
    workplace: null,
    education: null,
    website: null,
    avatarUrl: null,
    coverUrl: null,
    isActive: true,
    isOnline: true,
    lockReason: null,
    lockedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

export function apiOk<T>(
  data: T,
  meta?: MockPaginationMeta | null,
  message = 'Thành công',
): ApiEnvelope<T> {
  return {
    success: true,
    message,
    data,
    ...(meta !== undefined ? { meta } : {}),
    timestamp: new Date().toISOString(),
  };
}

export function apiErr(
  status: number,
  message: string,
  extra?: { code?: string; error?: string; details?: Record<string, unknown> },
) {
  return {
    statusCode: status,
    success: false,
    message,
    error: extra?.error ?? message,
    ...(extra?.code ? { code: extra.code } : {}),
    ...(extra?.details ? { details: extra.details } : {}),
    timestamp: new Date().toISOString(),
  };
}

export function buildCorsHeaders(request: Request): Record<string, string> {
  const origin = request.headers()['origin'] || 'http://127.0.0.1:5173';
  const reqHeaders =
    request.headers()['access-control-request-headers'] ||
    'Authorization, Content-Type, Accept, X-Requested-With';
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-credentials': 'true',
    'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'access-control-allow-headers': reqHeaders,
    vary: 'Origin',
  };
}

export async function fulfillJson(
  route: Route,
  status: number,
  body: unknown,
  extraHeaders?: Record<string, string>,
): Promise<void> {
  await route.fulfill({
    status,
    contentType: 'application/json; charset=utf-8',
    headers: {
      ...buildCorsHeaders(route.request()),
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  });
}

function isApiPathname(pathname: string): boolean {
  return API_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function parseRequestBody(request: Request): { rawBody: string | null; body: unknown } {
  const rawBody = request.postData();
  if (rawBody === null || rawBody === '') {
    return { rawBody: null, body: null };
  }
  try {
    return { rawBody, body: JSON.parse(rawBody) };
  } catch {
    return { rawBody, body: rawBody };
  }
}

function buildDefaultResponse(
  method: string,
  pathname: string,
  defaultUser: MockUser,
): unknown {
  if (pathname === '/health') {
    return apiOk({ status: 'ok' });
  }
  if (pathname === '/auth/me' && method === 'GET') {
    return apiOk(defaultUser);
  }
  if (pathname === '/auth/refresh') {
    return apiOk({
      accessToken: 'mock-refreshed-access-token',
      refreshToken: 'mock-refreshed-refresh-token',
      user: defaultUser,
    });
  }
  if (pathname === '/auth/logout') {
    return apiOk({ ok: true });
  }
  if (pathname === '/auth/sessions' && method === 'GET') {
    return apiOk([]);
  }
  if (pathname === '/system/content-limits' || pathname === '/admin/system/content-limits') {
    return apiOk({
      postMaxFiles: 8,
      postMaxFileSizeMb: 25,
      messageMaxFiles: 8,
      messageMaxFileSizeMb: 25,
      profileImageMaxSizeMb: 5,
      groupImageMaxSizeMb: 10,
      postMaxCharacters: 5000,
      commentMaxCharacters: 1000,
      messageMaxCharacters: 5000,
    });
  }
  if (pathname.endsWith('/unread-count')) {
    return apiOk({ count: 0, unreadCount: 0 });
  }
  if (method === 'GET') {
    return apiOk([], DEFAULT_PAGINATION_META);
  }
  return apiOk({ ok: true });
}

export async function setupBaseApiMocks(
  page: Page,
  options: SetupBaseApiMocksOptions = {},
): Promise<BaseApiMocksHandle> {
  const stubSocket = options.stubSocket ?? true;
  const defaultUser = createMockUser({
    role: options.role ?? options.user?.role ?? 'CLIENT',
    ...options.user,
  });
  const requests: RecordedApiRequest[] = [];

  if (stubSocket && typeof page.routeWebSocket === 'function') {
    await page.routeWebSocket(/\/socket\.io/, () => {
      // Keep socket connections quietly open without server errors or reconnect storms.
    });
  }

  await page.route('**/*', async (route) => {
    const request = route.request();
    const resourceType = request.resourceType();

    // CRITICAL: Never intercept Vite ES modules, HTML documents, stylesheets, images, fonts, etc.
    if (resourceType !== 'xhr' && resourceType !== 'fetch') {
      return route.continue();
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(request.url());
    } catch {
      return route.continue();
    }

    const { pathname, search } = parsedUrl;

    if (stubSocket && pathname.includes('/socket.io')) {
      if (request.method() === 'OPTIONS') {
        return route.fulfill({ status: 204, headers: buildCorsHeaders(request) });
      }
      return route.fulfill({
        status: 200,
        contentType: 'text/plain; charset=utf-8',
        headers: buildCorsHeaders(request),
        body: '0{"sid":"mock-sid","upgrades":[],"pingInterval":25000,"pingTimeout":20000}',
      });
    }

    if (!isApiPathname(pathname)) {
      return route.continue();
    }

    if (request.method() === 'OPTIONS') {
      return route.fulfill({
        status: 204,
        headers: buildCorsHeaders(request),
      });
    }

    const { rawBody, body } = parseRequestBody(request);
    const searchParams: Record<string, string> = {};
    parsedUrl.searchParams.forEach((value, key) => {
      searchParams[key] = value;
    });

    const recorded: RecordedApiRequest = {
      method: request.method(),
      url: request.url(),
      pathname,
      search,
      searchParams,
      body,
      rawBody,
      headers: request.headers(),
      timestamp: Date.now(),
    };
    requests.push(recorded);

    if (options.customHandler) {
      const handled = await options.customHandler(route, recorded);
      if (handled) return;
    }

    const responseBody = buildDefaultResponse(recorded.method, pathname, defaultUser);
    return fulfillJson(route, 200, responseBody);
  });

  return {
    requests,
    getRequests(matcher) {
      if (!matcher) return [...requests];
      if (typeof matcher === 'string') {
        return requests.filter((r) => r.pathname.includes(matcher) || r.url.includes(matcher));
      }
      if (matcher instanceof RegExp) {
        return requests.filter((r) => matcher.test(r.url) || matcher.test(r.pathname));
      }
      return requests.filter(matcher);
    },
    clearRequests() {
      requests.length = 0;
    },
    defaultUser,
  };
}

export async function seedAuthStorage(
  page: Page,
  options: SeedAuthStorageOptions,
): Promise<MockUser> {
  const user = createMockUser({
    role: options.role,
    ...options.user,
  });
  const token = options.token ?? `mock-access-token-${options.role.toLowerCase()}`;
  const refreshToken =
    options.refreshToken ?? `mock-refresh-token-${options.role.toLowerCase()}`;

  await page.addInitScript(
    ({ seededToken, seededRefreshToken, seededUser }) => {
      window.localStorage.setItem('lyora:access_token', seededToken);
      window.localStorage.setItem('lyora:refresh_token', seededRefreshToken);
      window.localStorage.setItem('lyora:user_profile', JSON.stringify(seededUser));
    },
    {
      seededToken: token,
      seededRefreshToken: refreshToken,
      seededUser: user,
    },
  );

  return user;
}

export function collectPageErrors(page: Page): CollectedPageErrors {
  const pageErrors: Error[] = [];
  const consoleErrors: string[] = [];
  const unhandledRejections: string[] = [];

  page.on('pageerror', (err) => {
    pageErrors.push(err);
  });

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  // Expose helper so injected unhandledrejection listener reports directly back to Node.
  const bindingName = '__lyoraPlaywrightUnhandledRejection__';
  void page
    .exposeBinding(bindingName, (_source, message: string) => {
      unhandledRejections.push(String(message));
    })
    .catch(() => {
      // Ignore if already exposed on the same page.
    });

  void page.addInitScript((name) => {
    window.addEventListener('unhandledrejection', (event) => {
      const reason = event.reason;
      const text =
        reason instanceof Error
          ? `${reason.name}: ${reason.message}`
          : typeof reason === 'string'
            ? reason
            : (() => {
                try {
                  return JSON.stringify(reason);
                } catch {
                  return String(reason);
                }
              })();
      const win = window as unknown as Record<string, ((msg: string) => void) | undefined>;
      if (typeof win[name] === 'function') {
        win[name]!(text);
      }
    });
  }, bindingName);

  return {
    pageErrors,
    consoleErrors,
    unhandledRejections,
    clear() {
      pageErrors.length = 0;
      consoleErrors.length = 0;
      unhandledRejections.length = 0;
    },
  };
}
