import { describe, it, expect, vi, afterEach } from 'vitest';
import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import {
  CORE_CONSTANTS,
  createApiClient,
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
});
