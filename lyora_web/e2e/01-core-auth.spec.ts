import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  apiErr,
  apiOk,
  collectPageErrors,
  createMockUser,
  fulfillJson,
  seedAuthStorage,
  setupBaseApiMocks,
} from './helpers/mock-api';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SRC_ROOT = path.resolve(__dirname, '../src');

test.describe('Core & Auth Crash Audit (12 issues)', () => {
  test('[UI-CRASH-001] corrupt user_profile with valid access_token lands cleanly on /login without redirect loop', async ({
    page,
  }) => {
    const errors = collectPageErrors(page);
    await setupBaseApiMocks(page);

    await page.addInitScript(() => {
      window.localStorage.setItem('lyora:access_token', 'valid-token-abc');
      window.localStorage.setItem('lyora:refresh_token', 'valid-refresh-abc');
      window.localStorage.setItem('lyora:user_profile', '{corrupted-json');
    });

    await page.goto('/messages', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    // Must not loop/crash with Maximum update depth or navigation throttling
    expect(errors.pageErrors.map((e) => e.message)).toEqual([]);
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('button', { name: 'Đăng nhập' })).toBeVisible();
    // Wait briefly to confirm it stays settled on /login and does not bounce back
    await page.waitForTimeout(500);
    await expect(page).toHaveURL(/\/login$/);
  });

  test('[UI-CRASH-002] concurrent refreshSession and 401 query fire only one rotating refresh and preserve session', async ({
    page,
  }) => {
    const user = createMockUser({ role: 'CLIENT' });
    const mock = await setupBaseApiMocks(page, { user });
    await seedAuthStorage(page, {
      role: 'CLIENT',
      token: 'expired-access-token',
      refreshToken: 'RT1',
      user,
    });

    let rt1Used = false;
    let refreshAttempts = 0;

    await page.route('**/auth/refresh', async (route) => {
      const req = route.request();
      if (req.resourceType() !== 'xhr' && req.resourceType() !== 'fetch') {
        await route.continue();
        return;
      }
      if (req.method() === 'OPTIONS') {
        await fulfillJson(route, 204, '');
        return;
      }
      refreshAttempts += 1;
      const body = req.postDataJSON() as { refreshToken?: string } | null;
      const sentRt = body?.refreshToken;
      // Small delay so concurrent callers both hit /auth/refresh with RT1 before first finishes
      await new Promise((resolve) => setTimeout(resolve, 150));

      if (sentRt === 'RT1' && !rt1Used) {
        rt1Used = true;
        await fulfillJson(
          route,
          200,
          apiOk({
            accessToken: 'AT2',
            refreshToken: 'RT2',
            user,
          }),
        );
        return;
      }

      await fulfillJson(
        route,
        401,
        apiErr(401, 'Phiên đăng nhập đã bị thu hồi hoặc hết hạn.'),
      );
    });

    await page.route('**/notifications**', async (route) => {
      const req = route.request();
      if (req.resourceType() !== 'xhr' && req.resourceType() !== 'fetch') {
        await route.continue();
        return;
      }
      if (req.method() === 'OPTIONS') {
        await fulfillJson(route, 204, '');
        return;
      }
      const auth = req.headers()['authorization'] ?? '';
      if (auth === 'Bearer AT2') {
        await fulfillJson(route, 200, apiOk([], { page: 1, limit: 20, totalItems: 0, totalPages: 1, hasNextPage: false, hasPrevPage: false }));
        return;
      }
      await fulfillJson(route, 401, apiErr(401, 'Access token expired'));
    });

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1200);

    const storedAccess = await page.evaluate(() =>
      window.localStorage.getItem('lyora:access_token'),
    );
    const refreshCalls = mock.getRequests('/auth/refresh');
    expect(Math.max(refreshAttempts, refreshCalls.length)).toBe(1);
    expect(storedAccess).toBe('AT2');
  });

  test('[UI-CRASH-003] route render error displays Vietnamese ErrorBoundary instead of React Router default error screen', async ({
    page,
  }) => {
    await setupBaseApiMocks(page);
    await page.route('**/src/ui/client/home/HomeView.tsx*', async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'text/plain; charset=utf-8',
        body: 'Simulated chunk load failure',
      });
    });

    await page.goto('/', { waitUntil: 'domcontentloaded' });

    await expect(page.getByText('Unexpected Application Error!')).toHaveCount(0);
    await expect(page.getByText(/Đã xảy ra lỗi không mong muốn/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tải lại trang' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Về trang chủ' })).toBeVisible();
  });

  test('[UI-CRASH-004] TokenStorage.hasToken handles numeric storage value and setItem handles circular/undefined safely', async ({
    page,
  }) => {
    await setupBaseApiMocks(page);
    await page.goto('/login', { waitUntil: 'domcontentloaded' });

    const result = await page.evaluate(async () => {
      const importMod = (p: string) => import(/* @vite-ignore */ p);
      const { TokenStorage } = (await importMod('/src/core/storage/tokenStorage.ts')) as {
        TokenStorage: { hasToken: () => boolean };
      };
      const { localStorageService } = (await importMod('/src/core/storage/storageService.ts')) as {
        localStorageService: { setItem: (key: string, value: unknown) => void };
      };

      window.localStorage.setItem('lyora:access_token', '12345');
      let hasTokenError: string | null = null;
      let hasTokenValue: boolean | null = null;
      try {
        hasTokenValue = TokenStorage.hasToken();
      } catch (err) {
        hasTokenError = err instanceof Error ? err.message : String(err);
      }

      const circular: Record<string, unknown> = { name: 'loop' };
      circular.self = circular;
      let circularError: string | null = null;
      try {
        localStorageService.setItem('audit_circular', circular);
      } catch (err) {
        circularError = err instanceof Error ? err.message : String(err);
      }

      let undefError: string | null = null;
      try {
        localStorageService.setItem('audit_undef', undefined);
      } catch (err) {
        undefError = err instanceof Error ? err.message : String(err);
      }
      const storedUndef = window.localStorage.getItem('lyora:audit_undef');

      return { hasTokenError, hasTokenValue, circularError, undefError, storedUndef };
    });

    expect(result.hasTokenError).toBeNull();
    expect(result.circularError).toBeNull();
    expect(result.undefError).toBeNull();
    expect(result.storedUndef).not.toBe('undefined');
  });

  test('[UI-CRASH-007] concurrent 401 with malformed refresh response rejects queued requests with normalized ApiError and no loop', async ({
    page,
  }) => {
    await setupBaseApiMocks(page);

    let refreshHits = 0;
    await page.route('**/auth/refresh', async (route) => {
      const req = route.request();
      if (req.resourceType() !== 'xhr' && req.resourceType() !== 'fetch') {
        await route.continue();
        return;
      }
      if (req.method() === 'OPTIONS') {
        await fulfillJson(route, 204, '');
        return;
      }
      refreshHits += 1;
      await new Promise((resolve) => setTimeout(resolve, 100));
      await route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        headers: {
          'access-control-allow-origin': req.headers()['origin'] || 'http://127.0.0.1:5173',
          'access-control-allow-credentials': 'true',
        },
        body: '<html><body>Proxy Error</body></html>',
      });
    });

    await page.route('**/posts/audit-007-*', async (route) => {
      const req = route.request();
      if (req.resourceType() !== 'xhr' && req.resourceType() !== 'fetch') {
        await route.continue();
        return;
      }
      if (req.method() === 'OPTIONS') {
        await fulfillJson(route, 204, '');
        return;
      }
      await fulfillJson(route, 401, apiErr(401, 'Unauthorized'));
    });

    await page.goto('/login', { waitUntil: 'domcontentloaded' });

    const outcomes = await page.evaluate(async () => {
      // Write tokens directly so GuestRoute stays on /login without triggering ClientLayout mount refresh
      window.localStorage.setItem('lyora:access_token', 'expired-token-007');
      window.localStorage.setItem('lyora:refresh_token', 'RT-007');

      const importMod = (p: string) => import(/* @vite-ignore */ p);
      const { createApiClient } = (await importMod('/src/core/api/apiClient.ts')) as {
        createApiClient: (baseUrl?: string) => { get: (url: string) => Promise<unknown> };
      };
      const client = createApiClient('http://localhost:3000');
      const results = await Promise.allSettled([
        client.get('/posts/audit-007-a'),
        client.get('/posts/audit-007-b'),
      ]);
      return results.map((r) => {
        if (r.status === 'fulfilled') return { ok: true, error: null };
        const err = r.reason as Record<string, unknown> | null;
        return {
          ok: false,
          isErrorInstance: err instanceof Error,
          message: typeof err?.message === 'string' ? err.message : String(err?.message ?? ''),
          hasStatusCode: typeof err?.statusCode === 'number',
          hasIsNetworkError: typeof err?.isNetworkError === 'boolean',
        };
      });
    });

    expect(refreshHits).toBe(1);
    for (const outcome of outcomes) {
      expect(outcome.ok).toBe(false);
      expect(outcome.message).not.toContain("Cannot destructure property 'accessToken'");
      expect(outcome.hasStatusCode).toBe(true);
      expect(outcome.hasIsNetworkError).toBe(true);
    }
  });

  test('[UI-CRASH-011] concurrent connect() and waitForConnection() keep initial socket alive and resolve', async ({
    page,
  }) => {
    await setupBaseApiMocks(page);
    await seedAuthStorage(page, {
      role: 'CLIENT',
      token: 'ws-token-011',
      refreshToken: 'ws-rt-011',
    });
    await page.goto('/login', { waitUntil: 'domcontentloaded' });

    const result = await page.evaluate(async () => {
      const importMod = (p: string) => import(/* @vite-ignore */ p);
      const { WebSocketService } = (await importMod('/src/core/websocket/WebSocketService.ts')) as {
        WebSocketService: new (cfg?: { url?: string }) => {
          connect: () => void;
          disconnect: () => void;
          waitForConnection: () => Promise<unknown>;
          socket: {
            connected: boolean;
            disconnect: () => void;
            on: (ev: string, fn: (...args: unknown[]) => void) => void;
            once: (ev: string, fn: (...args: unknown[]) => void) => void;
            off: (ev: string, fn?: (...args: unknown[]) => void) => void;
            removeAllListeners: () => void;
          } | null;
        };
      };

      const service = new WebSocketService({ url: 'http://127.0.0.1:19999' });
      service.connect();

      const firstSocket = service.socket;
      let firstSocketDisconnected = false;
      const listeners = new Map<string, Array<(...args: unknown[]) => void>>();

      // Replace socket1 with a controllable mock representing an in-flight connecting socket
      const mockSocket1 = {
        connected: false,
        disconnect: () => {
          firstSocketDisconnected = true;
          mockSocket1.connected = false;
        },
        on: (ev: string, fn: (...args: unknown[]) => void) => {
          const list = listeners.get(ev) ?? [];
          list.push(fn);
          listeners.set(ev, list);
        },
        once: (ev: string, fn: (...args: unknown[]) => void) => {
          const list = listeners.get(ev) ?? [];
          list.push(fn);
          listeners.set(ev, list);
        },
        off: (ev: string, fn?: (...args: unknown[]) => void) => {
          if (!fn) {
            listeners.delete(ev);
            return;
          }
          listeners.set(
            ev,
            (listeners.get(ev) ?? []).filter((f) => f !== fn),
          );
        },
        removeAllListeners: () => listeners.clear(),
      };
      firstSocket?.removeAllListeners();
      firstSocket?.disconnect();
      service.socket = mockSocket1;

      const waitPromise = service.waitForConnection();

      // Simulate socket1 completing handshake shortly after waitForConnection() is invoked
      setTimeout(() => {
        mockSocket1.connected = true;
        for (const fn of [...(listeners.get('connect') ?? [])]) {
          fn();
        }
      }, 30);

      let resolved = false;
      let sameSocket = false;
      let timedOut = false;
      let disconnectedDuringWait = false;
      try {
        const winner = await Promise.race([
          waitPromise.then((s) => ({ kind: 'ok' as const, s })),
          new Promise<{ kind: 'timeout' }>((resolve) =>
            setTimeout(() => resolve({ kind: 'timeout' }), 1000),
          ),
        ]);
        disconnectedDuringWait = firstSocketDisconnected;
        if (winner.kind === 'ok') {
          resolved = true;
          sameSocket = winner.s === mockSocket1;
        } else {
          timedOut = true;
        }
      } finally {
        service.disconnect();
      }

      return { firstSocketDisconnected: disconnectedDuringWait, resolved, sameSocket, timedOut };
    });

    expect(result.firstSocketDisconnected).toBe(false);
    expect(result.timedOut).toBe(false);
    expect(result.resolved).toBe(true);
    expect(result.sameSocket).toBe(true);
  });

  test('[UI-CRASH-024] direct HTML navigation to /posts/test-123 serves SPA and redirects to /post/test-123', async ({
    page,
    baseURL,
  }) => {
    await setupBaseApiMocks(page);

    const targetUrl = new URL('/posts/test-123', baseURL || 'http://127.0.0.1:5173').toString();
    const response = await page.request.get(targetUrl, {
      headers: { Accept: 'text/html,application/xhtml+xml' },
    });
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type'] ?? '').toContain('text/html');
    const html = await response.text();
    expect(html).toContain('<div id="root">');

    await page.goto('/posts/test-123', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/post\/test-123$/);
  });

  test('[UI-CRASH-026] login with rememberMe=false and refresh keeps tokens strictly in sessionStorage', async ({
    page,
  }) => {
    const user = createMockUser({ role: 'CLIENT', email: 'session@lyora.test' });
    await setupBaseApiMocks(page, { user });

    await page.route('**/auth/login', async (route) => {
      if (route.request().method() === 'OPTIONS') {
        await fulfillJson(route, 204, '');
        return;
      }
      await fulfillJson(
        route,
        200,
        apiOk({
          accessToken: 'AT-SESSION-1',
          refreshToken: 'RT-SESSION-1',
          user,
        }),
      );
    });

    await page.route('**/auth/refresh', async (route) => {
      if (route.request().method() === 'OPTIONS') {
        await fulfillJson(route, 204, '');
        return;
      }
      await fulfillJson(
        route,
        200,
        apiOk({
          accessToken: 'AT-SESSION-2',
          refreshToken: 'RT-SESSION-2',
          user,
        }),
      );
    });

    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.locator('input[name="email"]').fill('session@lyora.test');
    await page.locator('input[name="password"]').fill('Password123!');
    await page.locator('input[name="rememberMe"]').uncheck();
    await page.getByRole('button', { name: 'Đăng nhập' }).click();

    await expect(page).toHaveURL(/\/$/);
    await page.waitForTimeout(500);

    const storageAfterRefresh = await page.evaluate(async () => {
      const importMod = (p: string) => import(/* @vite-ignore */ p);
      const { authService } = (await importMod('/src/features/auth/services/auth.service.ts')) as {
        authService: { refreshSession: (force?: boolean) => Promise<unknown> };
      };
      await authService.refreshSession(true);
      return {
        localAccess: window.localStorage.getItem('lyora:access_token'),
        localRefresh: window.localStorage.getItem('lyora:refresh_token'),
        sessionAccess: window.sessionStorage.getItem('lyora:access_token'),
        sessionRefresh: window.sessionStorage.getItem('lyora:refresh_token'),
      };
    });

    expect(storageAfterRefresh.localAccess).toBeNull();
    expect(storageAfterRefresh.localRefresh).toBeNull();
    expect(storageAfterRefresh.sessionAccess).toBe('AT-SESSION-2');
    expect(storageAfterRefresh.sessionRefresh).toBe('RT-SESSION-2');
  });

  test('[UI-CRASH-046] ErrorBoundary.tsx has no runtime value-import cycle through @/core', async () => {
    const startFile = path.resolve(SRC_ROOT, 'core/providers/ErrorBoundary.tsx');

    const resolveModulePath = (fromFile: string, specifier: string): string | null => {
      let base: string | null = null;
      if (specifier === '@/core') base = path.resolve(SRC_ROOT, 'core');
      else if (specifier.startsWith('@/')) base = path.resolve(SRC_ROOT, specifier.slice(2));
      else if (specifier === '@core') base = path.resolve(SRC_ROOT, 'core');
      else if (specifier.startsWith('@core/')) base = path.resolve(SRC_ROOT, 'core', specifier.slice(6));
      else if (specifier.startsWith('.')) base = path.resolve(path.dirname(fromFile), specifier);
      else return null;

      const candidates = [
        base,
        `${base}.ts`,
        `${base}.tsx`,
        path.join(base, 'index.ts'),
        path.join(base, 'index.tsx'),
      ];
      return candidates.find((c) => fs.existsSync(c) && fs.statSync(c).isFile()) ?? null;
    };

    const extractValueImports = (filePath: string): string[] => {
      const content = fs.readFileSync(filePath, 'utf-8');
      const specifiers: string[] = [];
      const regex = /^(?:import|export)\s+(?!type\b)(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/gm;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(content)) !== null) {
        specifiers.push(match[1]);
      }
      return specifiers;
    };

    const cycles: string[] = [];
    const visited = new Set<string>();
    const dfs = (current: string, stack: string[]) => {
      for (const spec of extractValueImports(current)) {
        const resolved = resolveModulePath(current, spec);
        if (!resolved) continue;
        if (resolved === startFile) {
          cycles.push([...stack, resolved].map((f) => path.relative(SRC_ROOT, f)).join(' -> '));
          continue;
        }
        if (stack.includes(resolved) || visited.has(resolved)) continue;
        dfs(resolved, [...stack, resolved]);
      }
      visited.add(current);
    };

    dfs(startFile, [startFile]);
    expect(cycles).toEqual([]);
  });

  test('[UI-CRASH-047] WebSocketService normalizes URL whitespace/double slashes and isolates throwing status listeners', async ({
    page,
  }) => {
    await setupBaseApiMocks(page);
    await page.goto('/login', { waitUntil: 'domcontentloaded' });

    const result = await page.evaluate(async () => {
      const importMod = (p: string) => import(/* @vite-ignore */ p);
      const { WebSocketService } = (await importMod('/src/core/websocket/WebSocketService.ts')) as {
        WebSocketService: new (cfg?: { url?: string }) => {
          config: { url: string };
          onStatusChange: (cb: (status: string) => void) => () => void;
          setStatus: (status: string) => void;
        };
      };

      const service = new WebSocketService({ url: '  https://example.com//  ' });
      const normalizedUrl = service.config.url;

      const received: string[] = [];
      service.onStatusChange((status) => {
        if (status === 'CONNECTING') {
          throw new Error('Listener failure simulation');
        }
      });
      service.onStatusChange((status) => {
        received.push(status);
      });

      let setStatusError: string | null = null;
      try {
        service.setStatus('CONNECTING');
      } catch (err) {
        setStatusError = err instanceof Error ? err.message : String(err);
      }

      return { normalizedUrl, received, setStatusError };
    });

    expect(result.normalizedUrl).toBe('https://example.com');
    expect(result.setStatusError).toBeNull();
    expect(result.received).toContain('CONNECTING');
  });

  test('[UI-CRASH-057] AppImage chains onError, buildApiError handles non-string message[0], authService guards missing response.data', async ({
    page,
  }) => {
    const appImageSrc = fs.readFileSync(
      path.resolve(SRC_ROOT, 'core/components/AppImage.tsx'),
      'utf-8',
    );
    // Must destructure onError rather than letting {...props} overwrite onError={handleError}
    const destructuresOnError = /onError\b/.test(appImageSrc.split('return (')[0]);
    const spreadsAfterHandleError = /onError=\{handleError\}[\s\S]*\{\.\.\.props\}/.test(
      appImageSrc,
    );
    expect(destructuresOnError && !spreadsAfterHandleError).toBe(true);

    await setupBaseApiMocks(page);
    await page.route('**/audit-057-nonstring', async (route) => {
      if (route.request().method() === 'OPTIONS') {
        await fulfillJson(route, 204, '');
        return;
      }
      await fulfillJson(route, 400, {
        statusCode: 400,
        message: [{ field: 'email', reason: 'invalid' }],
        error: 'Bad Request',
      });
    });

    await page.goto('/login', { waitUntil: 'domcontentloaded' });

    const check = await page.evaluate(async () => {
      const importMod = (p: string) => import(/* @vite-ignore */ p);
      const { createApiClient } = (await importMod('/src/core/api/apiClient.ts')) as {
        createApiClient: (baseUrl?: string) => { get: (url: string) => Promise<unknown> };
      };
      const { AuthService } = (await importMod('/src/features/auth/services/auth.service.ts')) as {
        AuthService: new (repo: unknown) => {
          login: (creds: { email: string; password: string }) => Promise<unknown>;
        };
      };

      const client = createApiClient('http://localhost:3000');
      let apiMsgType = 'none';
      try {
        await client.get('/audit-057-nonstring');
      } catch (err) {
        apiMsgType = typeof (err as { message?: unknown })?.message;
      }

      const authSvc = new AuthService({
        login: async () => ({ success: true }),
      });
      let authErrName = '';
      let authErrMessage = '';
      try {
        await authSvc.login({ email: 'a@b.c', password: 'secret' });
      } catch (err) {
        authErrName = err instanceof Error ? err.name : 'unknown';
        authErrMessage = err instanceof Error ? err.message : String(err);
      }

      return { apiMsgType, authErrName, authErrMessage };
    });

    expect(check.apiMsgType).toBe('string');
    expect(check.authErrName).not.toBe('TypeError');
    expect(check.authErrMessage).not.toContain("Cannot destructure property 'accessToken'");
  });

  test('[UI-CRASH-058] getSessionIdFromToken handles non-string input, unpadded Base64URL, and UTF-8 JWT payload', async ({
    page,
  }) => {
    await setupBaseApiMocks(page);
    await page.goto('/login', { waitUntil: 'domcontentloaded' });

    const result = await page.evaluate(async () => {
      const importMod = (p: string) => import(/* @vite-ignore */ p);
      const { getSessionIdFromToken } = (await importMod('/src/core/utils/jwt.ts')) as {
        getSessionIdFromToken: (token?: unknown) => string | null;
      };

      let nonStringError: string | null = null;
      let nonStringValue: string | null = null;
      try {
        nonStringValue = getSessionIdFromToken(12345);
      } catch (err) {
        nonStringError = err instanceof Error ? err.message : String(err);
      }

      const payloadJson = JSON.stringify({ sessionId: 'phiên-123', name: 'Nguyễn Văn A' });
      const utf8Bytes = new TextEncoder().encode(payloadJson);
      let binary = '';
      for (const byte of utf8Bytes) binary += String.fromCharCode(byte);
      const base64UrlUnpadded = btoa(binary)
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/g, '');
      const fakeJwt = `eyJhbGciOiJIUzI1NiJ9.${base64UrlUnpadded}.sig`;

      const utf8SessionId = getSessionIdFromToken(fakeJwt);
      return { nonStringError, nonStringValue, utf8SessionId };
    });

    expect(result.nonStringError).toBeNull();
    expect(result.nonStringValue).toBeNull();
    expect(result.utf8SessionId).toBe('phiên-123');
  });
});
