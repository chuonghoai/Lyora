import { describe, it, expect, vi, afterEach } from 'vitest';
import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import {
  CORE_CONSTANTS,
  createApiClient,
  executeSharedTokenRefresh,
  isApiError,
  isPublicEndpoint,
  resolveApiBaseUrl,
  toast,
  type ApiError,
  type ApiResponse,
} from '@core';
import { TokenStorage } from '@/core/storage';

describe('ApiClient & Response Types', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    TokenStorage.clearAuth();
  });
  it('should resolve base URL directly without appending /api prefix', () => {
    expect(resolveApiBaseUrl(undefined)).toBe('');
    expect(resolveApiBaseUrl('')).toBe('');
    expect(resolveApiBaseUrl('http://localhost:3000/')).toBe('http://localhost:3000');
    expect(resolveApiBaseUrl('https://api.lyora.example')).toBe('https://api.lyora.example');
  });

  it('should keep all configured endpoints free of /api prefix and match backend routes', () => {
    const endpointValues = Object.values(CORE_CONSTANTS.API_ENDPOINTS);
    for (const endpoint of endpointValues) {
      expect(endpoint.startsWith('/')).toBe(true);
      expect(endpoint.startsWith('/api')).toBe(false);
    }

    expect(isPublicEndpoint('/health')).toBe(true);
    expect(isPublicEndpoint('/auth/login?next=home')).toBe(true);
    expect(isPublicEndpoint('/auth/me')).toBe(false);
    expect(isPublicEndpoint('/users/statistics')).toBe(false);
  });

  it('should correctly identify ApiError using isApiError guard', () => {
    const errorObj: ApiError = {
      statusCode: 401,
      message: 'Email hoặc mật khẩu không chính xác',
      error: 'Unauthorized',
    };
    expect(isApiError(errorObj)).toBe(true);

    const nonApiError = new Error('Regular Error');
    expect(isApiError(nonApiError)).toBe(false);
    expect(isApiError(null)).toBe(false);
    expect(isApiError('string')).toBe(false);
  });

  it('should handle ApiResponse wrapping contract correctly', () => {
    const mockSuccessPayload: ApiResponse<{ id: string; role: string }> = {
      success: true,
      message: 'Thao tác thành công',
      data: { id: 'usr-1', role: 'CLIENT' },
    };

    expect(mockSuccessPayload.success).toBe(true);
    expect(mockSuccessPayload.message).toBe('Thao tác thành công');
    expect(mockSuccessPayload.data.id).toBe('usr-1');
  });

  it('should supply stored token for authenticated requests', () => {
    TokenStorage.clearAuth();
    expect(TokenStorage.getAccessToken()).toBeNull();

    TokenStorage.setAccessToken('sample_auth_jwt_token_xyz');
    const token = TokenStorage.getAccessToken();
    expect(token).toBe('sample_auth_jwt_token_xyz');

    const authHeader = `Bearer ${token}`;
    expect(authHeader).toBe('Bearer sample_auth_jwt_token_xyz');
    TokenStorage.clearAuth();
  });

  it('should preserve explicit Authorization header on /auth/logout even after TokenStorage is cleared', async () => {
    const capturedAuthHeaders: Array<string | undefined> = [];
    const client = createApiClient('http://localhost:3000');

    TokenStorage.clearAuth();

    client.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      const authHeader =
        (typeof config.headers?.get === 'function'
          ? (config.headers.get('Authorization') as string | undefined)
          : undefined) ??
        (config.headers?.Authorization as string | undefined);
      capturedAuthHeaders.push(authHeader);
      return {
        data: { success: true, data: { loggedOut: true } },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    };

    const res = await client.post(
      CORE_CONSTANTS.API_ENDPOINTS.AUTH_LOGOUT,
      undefined,
      { headers: { Authorization: 'Bearer snapshotted_token_123' } },
    );

    expect(capturedAuthHeaders).toEqual(['Bearer snapshotted_token_123']);
    expect(res).toEqual({ success: true, data: { loggedOut: true } });
  });

  it('should not trigger /auth/refresh or clear newer session when background /auth/logout returns 401', async () => {
    const client = createApiClient('http://localhost:3000');
    const refreshPostSpy = vi.spyOn(axios, 'post');
    const toastErrorSpy = vi.spyOn(toast, 'error').mockImplementation(() => '');

    TokenStorage.saveAuthSession('newer_access_token', 'newer_refresh_token', {
      id: 'u-new',
      email: 'new@lyora.com',
      fullName: 'New User',
      role: 'CLIENT',
    });

    client.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      throw new AxiosError(
        'Unauthorized',
        'ERR_BAD_REQUEST',
        config,
        {},
        {
          data: { message: 'Token revoked' },
          status: 401,
          statusText: 'Unauthorized',
          headers: {},
          config,
        },
      );
    };

    await expect(
      client.post(CORE_CONSTANTS.API_ENDPOINTS.AUTH_LOGOUT, undefined, {
        headers: { Authorization: 'Bearer old_snapshotted_token' },
      }),
    ).rejects.toMatchObject({ statusCode: 401 });

    expect(refreshPostSpy).not.toHaveBeenCalled();
    expect(toastErrorSpy).not.toHaveBeenCalled();
    expect(TokenStorage.getAccessToken()).toBe('newer_access_token');
    expect(TokenStorage.getRefreshToken()).toBe('newer_refresh_token');
  });

  it('should deduplicate 6 concurrent 401 requests behind a single refresh without runaway logout', async () => {
    const client = createApiClient('http://localhost:3000');
    const toastErrorSpy = vi.spyOn(toast, 'error').mockImplementation(() => '');
    TokenStorage.saveAuthSession('expired_at', 'valid_rt', {
      id: 'u-1',
      email: 'u1@lyora.com',
      fullName: 'User One',
      role: 'CLIENT',
    });

    const refreshPostSpy = vi.spyOn(axios, 'post').mockImplementationOnce(async () => {
      await new Promise((resolve) => setTimeout(resolve, 25));
      return {
        data: {
          success: true,
          data: {
            accessToken: 'fresh_at',
            refreshToken: 'fresh_rt',
          },
        },
      };
    });

    client.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      const authHeader =
        (typeof config.headers?.get === 'function'
          ? (config.headers.get('Authorization') as string | undefined)
          : undefined) ?? (config.headers?.Authorization as string | undefined);
      if (authHeader === 'Bearer fresh_at') {
        return {
          data: { success: true, data: { ok: true } },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        };
      }
      throw new AxiosError(
        'Unauthorized',
        'ERR_BAD_REQUEST',
        config,
        {},
        {
          data: { message: 'Token expired' },
          status: 401,
          statusText: 'Unauthorized',
          headers: {},
          config,
        },
      );
    };

    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) => client.get(`/items/${i}`)),
    );

    expect(results).toHaveLength(6);
    expect(refreshPostSpy).toHaveBeenCalledTimes(1);
    expect(toastErrorSpy).not.toHaveBeenCalled();
    expect(TokenStorage.getAccessToken()).toBe('fresh_at');
    expect(TokenStorage.getRefreshToken()).toBe('fresh_rt');
  });

  it('should preserve auth session when /auth/refresh fails with 503 or network error', async () => {
    const client = createApiClient('http://localhost:3000');
    const toastErrorSpy = vi.spyOn(toast, 'error').mockImplementation(() => '');
    TokenStorage.saveAuthSession('expired_at', 'valid_rt', {
      id: 'u-1',
      email: 'u1@lyora.com',
      fullName: 'User One',
      role: 'CLIENT',
    });

    vi.spyOn(axios, 'post').mockRejectedValueOnce(
      new AxiosError(
        'Service Unavailable',
        'ERR_BAD_RESPONSE',
        {} as InternalAxiosRequestConfig,
        {},
        {
          data: { message: 'Hệ thống xác thực đang tạm bận' },
          status: 503,
          statusText: 'Service Unavailable',
          headers: {},
          config: {} as InternalAxiosRequestConfig,
        },
      ),
    );

    client.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      throw new AxiosError(
        'Unauthorized',
        'ERR_BAD_REQUEST',
        config,
        {},
        {
          data: { message: 'Expired' },
          status: 401,
          statusText: 'Unauthorized',
          headers: {},
          config,
        },
      );
    };

    await expect(client.get('/protected-503')).rejects.toMatchObject({ statusCode: 503 });
    expect(TokenStorage.getAccessToken()).toBe('expired_at');
    expect(TokenStorage.getRefreshToken()).toBe('valid_rt');
    expect(toastErrorSpy).not.toHaveBeenCalled();
  });

  it('should clear auth session when /auth/refresh returns 401 for the active refresh token', async () => {
    const client = createApiClient('http://localhost:3000');
    const toastErrorSpy = vi.spyOn(toast, 'error').mockImplementation(() => '');
    TokenStorage.saveAuthSession('expired_at', 'revoked_rt', {
      id: 'u-1',
      email: 'u1@lyora.com',
      fullName: 'User One',
      role: 'CLIENT',
    });

    vi.spyOn(axios, 'post').mockRejectedValueOnce(
      new AxiosError(
        'Unauthorized',
        'ERR_BAD_REQUEST',
        {} as InternalAxiosRequestConfig,
        {},
        {
          data: { message: 'Session revoked' },
          status: 401,
          statusText: 'Unauthorized',
          headers: {},
          config: {} as InternalAxiosRequestConfig,
        },
      ),
    );

    client.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      throw new AxiosError(
        'Unauthorized',
        'ERR_BAD_REQUEST',
        config,
        {},
        {
          data: { message: 'Expired' },
          status: 401,
          statusText: 'Unauthorized',
          headers: {},
          config,
        },
      );
    };

    await expect(client.get('/protected-401')).rejects.toMatchObject({ statusCode: 401 });
    expect(TokenStorage.getAccessToken()).toBeNull();
    expect(TokenStorage.getRefreshToken()).toBeNull();
    expect(toastErrorSpy).toHaveBeenCalledTimes(1);
  });

  it('should converge via cross-tab Web Lock when another tab rotated refreshToken before lock callback ran', async () => {
    const originalLocksDescriptor = Object.getOwnPropertyDescriptor(navigator, 'locks');
    try {
      Object.defineProperty(navigator, 'locks', {
        configurable: true,
        value: {
          request: async <T,>(_name: string, fn: () => Promise<T>): Promise<T> => {
            // Giả lập tab khác đã xoay vòng token trong lúc tab này chờ lock
            TokenStorage.updateTokens('other_tab_at', 'other_tab_rt');
            return fn();
          },
        },
      });

      TokenStorage.saveAuthSession('stale_at', 'stale_rt', {
        id: 'u-1',
        email: 'u1@lyora.com',
        fullName: 'User One',
        role: 'CLIENT',
      });

      const executor = vi.fn();
      const result = await executeSharedTokenRefresh(executor);

      expect(executor).not.toHaveBeenCalled();
      expect(result).toMatchObject({
        accessToken: 'other_tab_at',
        refreshToken: 'other_tab_rt',
      });
    } finally {
      if (originalLocksDescriptor) {
        Object.defineProperty(navigator, 'locks', originalLocksDescriptor);
      } else {
        delete (navigator as unknown as { locks?: unknown }).locks;
      }
    }
  });
});
