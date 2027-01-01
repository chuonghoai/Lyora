import { describe, it, expect, beforeEach, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { AuthService } from '@/features/auth/services/auth.service';
import type { IAuthRepository } from '@/features/auth/repositories/auth.repository';
import {
  localStorageService,
  sessionStorageService,
  TokenStorage,
  webSocketService,
} from '@/core';

describe('AuthService (Data Layer)', () => {
  let mockRepository: IAuthRepository;
  let authService: AuthService;

  beforeEach(() => {
    TokenStorage.clearAuth();

    mockRepository = {
      login: vi.fn().mockResolvedValue({
        success: true,
        message: 'Đăng nhập thành công',
        data: {
          accessToken: 'mock_access_jwt',
          refreshToken: 'mock_refresh_jwt',
          user: {
            id: 'u-1',
            email: 'test@lyora.com',
            fullName: 'Test User',
            role: 'CLIENT',
          },
        },
      }),
      register: vi.fn().mockResolvedValue({
        success: true,
        message: 'Đăng ký thành công',
        data: {
          accessToken: 'reg_access_jwt',
          refreshToken: 'reg_refresh_jwt',
          user: {
            id: 'u-2',
            email: 'reg@lyora.com',
            fullName: 'Registered User',
            role: 'CLIENT',
          },
        },
      }),
      sendRegisterOtp: vi.fn().mockResolvedValue({
        success: true,
        data: { email: 'reg@lyora.com', cooldownSeconds: 60 },
      }),
      sendForgotPasswordOtp: vi.fn().mockResolvedValue({
        success: true,
        data: { email: 'test@lyora.com', cooldownSeconds: 60 },
      }),
      verifyForgotPasswordOtp: vi.fn().mockResolvedValue({
        success: true,
        data: { resetToken: 'mock_reset_token' },
      }),
      resetPassword: vi.fn().mockResolvedValue({
        success: true,
        data: { success: true },
      }),
      refreshToken: vi.fn(),
      logout: vi.fn().mockResolvedValue({
        success: true,
        data: { loggedOut: true },
      }),
      getMe: vi.fn(),
      changePassword: vi.fn().mockResolvedValue({
        success: true,
        data: { changed: true, revokedOtherSessionsCount: 0 },
      }),
      getSessions: vi.fn().mockResolvedValue({
        success: true,
        data: [],
      }),
      revokeSession: vi.fn().mockResolvedValue({
        success: true,
        data: { revoked: true },
      }),
      revokeOtherSessions: vi.fn().mockResolvedValue({
        success: true,
        data: { revokedCount: 2 },
      }),
    };

    authService = new AuthService(mockRepository);
  });

  it('should authenticate and store session data on login()', async () => {
    const session = await authService.login({
      email: 'test@lyora.com',
      password: 'password123',
    });

    expect(session.accessToken).toBe('mock_access_jwt');
    expect(session.user.email).toBe('test@lyora.com');
    expect(TokenStorage.getAccessToken()).toBe('mock_access_jwt');
    expect(authService.hasActiveSession()).toBe(true);
  });

  it('should register and store session data on register()', async () => {
    const session = await authService.register({
      email: 'reg@lyora.com',
      password: 'password123',
      fullName: 'Registered User',
      otp: '123456',
    });

    expect(session.accessToken).toBe('reg_access_jwt');
    expect(TokenStorage.getUser()?.fullName).toBe('Registered User');
  });

  it('should send register OTP via sendRegisterOtp()', async () => {
    const res = await authService.sendRegisterOtp({ email: 'reg@lyora.com' });
    expect(res.cooldownSeconds).toBe(60);
    expect(mockRepository.sendRegisterOtp).toHaveBeenCalledWith({ email: 'reg@lyora.com' });
  });

  it('should send forgot password OTP via sendForgotPasswordOtp()', async () => {
    const res = await authService.sendForgotPasswordOtp({ email: 'test@lyora.com' });
    expect(res.cooldownSeconds).toBe(60);
    expect(mockRepository.sendForgotPasswordOtp).toHaveBeenCalledWith({ email: 'test@lyora.com' });
  });

  it('should verify forgot password OTP and return resetToken', async () => {
    const res = await authService.verifyForgotPasswordOtp({
      email: 'test@lyora.com',
      otp: '123456',
    });
    expect(res.resetToken).toBe('mock_reset_token');
    expect(mockRepository.verifyForgotPasswordOtp).toHaveBeenCalledWith({
      email: 'test@lyora.com',
      otp: '123456',
    });
  });

  it('should reset password via resetPassword()', async () => {
    await authService.resetPassword({
      email: 'test@lyora.com',
      resetToken: 'mock_reset_token',
      newPassword: 'newPassword123',
    });
    expect(mockRepository.resetPassword).toHaveBeenCalledWith({
      email: 'test@lyora.com',
      resetToken: 'mock_reset_token',
      newPassword: 'newPassword123',
    });
  });

  it('should clear session on logout()', async () => {
    await authService.login({
      email: 'test@lyora.com',
      password: 'password123',
    });
    expect(authService.hasActiveSession()).toBe(true);

    await authService.logout();
    expect(mockRepository.logout).toHaveBeenCalledTimes(1);
    expect(authService.hasActiveSession()).toBe(false);
    expect(TokenStorage.getAccessToken()).toBeNull();
  });

  it('should still clear local session when logout API fails', async () => {
    await authService.login({
      email: 'test@lyora.com',
      password: 'password123',
    });
    vi.mocked(mockRepository.logout).mockRejectedValueOnce(new Error('Network error'));

    await expect(authService.logout()).resolves.toBeUndefined();
    expect(authService.hasActiveSession()).toBe(false);
    expect(TokenStorage.getAccessToken()).toBeNull();
  });

  it('should silently refresh session and deduplicate concurrent refreshSession() calls', async () => {
    TokenStorage.saveAuthSession('old_access', 'old_refresh', {
      id: 'u-1',
      email: 'test@lyora.com',
      fullName: 'Test User',
      role: 'CLIENT',
    });

    vi.mocked(mockRepository.refreshToken).mockResolvedValue({
      success: true,
      data: {
        accessToken: 'new_access_jwt',
        refreshToken: 'new_refresh_jwt',
        user: {
          id: 'u-1',
          email: 'test@lyora.com',
          fullName: 'Test User Updated',
          role: 'CLIENT',
          avatarUrl: 'https://example.com/avatar.png',
        },
      },
    });

    const [s1, s2] = await Promise.all([
      authService.refreshSession(),
      authService.refreshSession(),
    ]);

    expect(mockRepository.refreshToken).toHaveBeenCalledTimes(1);
    expect(s1?.accessToken).toBe('new_access_jwt');
    expect(s2?.accessToken).toBe('new_access_jwt');
    expect(TokenStorage.getRefreshToken()).toBe('new_refresh_jwt');
    expect(TokenStorage.getUser()?.avatarUrl).toBe('https://example.com/avatar.png');
  });

  it('should clear cached local/session storage, disconnect socket, and reset refresh cooldown on logout()', async () => {
    await authService.login({
      email: 'test@lyora.com',
      password: 'password123',
    });

    vi.mocked(mockRepository.refreshToken)
      .mockResolvedValueOnce({
        success: true,
        data: {
          accessToken: 'refreshed_1',
          refreshToken: 'refresh_1',
          user: {
            id: 'u-1',
            email: 'test@lyora.com',
            fullName: 'Test User',
            role: 'CLIENT',
          },
        },
      })
      .mockResolvedValueOnce({
        success: true,
        data: {
          accessToken: 'refreshed_2',
          refreshToken: 'refresh_2',
          user: {
            id: 'u-2',
            email: 'second@lyora.com',
            fullName: 'Second User',
            role: 'CLIENT',
          },
        },
      });

    await authService.refreshSession(true);

    localStorageService.setItem('lyora_search_history', ['abc']);
    localStorageService.setItem('post-composer-draft', { content: 'Bản nháp cũ' });
    localStorageService.setItem('lyora_sent_friend_requests:u-1', [{ targetUserId: 'u-3' }]);
    localStorageService.setItem('lyora_ui_preferences', { fontScale: 'large', reduceMotion: true });
    sessionStorageService.setItem('temp_state', 'old');
    const disconnectSpy = vi.spyOn(webSocketService, 'disconnect').mockImplementation(() => {});

    await authService.logout();

    expect(localStorageService.getItem('lyora_search_history')).toBeNull();
    expect(localStorageService.getItem('post-composer-draft')).toBeNull();
    expect(localStorageService.getItem('lyora_sent_friend_requests:u-1')).toBeNull();
    expect(localStorageService.getItem('lyora_ui_preferences')).toBeNull();
    expect(sessionStorageService.getItem('temp_state')).toBeNull();
    expect(disconnectSpy).toHaveBeenCalled();

    // Sau khi đăng xuất và đăng nhập lại ngay trong vòng <5s, cooldown refresh cũ không chặn phiên mới
    TokenStorage.saveAuthSession('acc_next', 'ref_next', {
      id: 'u-2',
      email: 'second@lyora.com',
      fullName: 'Second User',
      role: 'CLIENT',
    });
    const nextSession = await authService.refreshSession();
    expect(mockRepository.refreshToken).toHaveBeenCalledTimes(2);
    expect(nextSession?.accessToken).toBe('refreshed_2');
  });

  it('should change password via changePassword()', async () => {
    vi.mocked(mockRepository.changePassword!).mockResolvedValueOnce({
      success: true,
      data: { changed: true, revokedOtherSessionsCount: 3 },
    });

    const res = await authService.changePassword({
      currentPassword: 'oldPassword',
      newPassword: 'newPassword123',
      revokeOtherSessions: true,
    });

    expect(res).toEqual({ changed: true, revokedOtherSessionsCount: 3 });
    expect(mockRepository.changePassword).toHaveBeenCalledWith({
      currentPassword: 'oldPassword',
      newPassword: 'newPassword123',
      revokeOtherSessions: true,
    });
  });

  it('should fetch and revoke user sessions', async () => {
    const mockSessions = [
      {
        sessionId: 'sess-1',
        status: 'CURRENT' as const,
        isCurrent: true,
        deviceLabel: 'Chrome trên Windows',
        browser: 'Chrome',
        os: 'Windows',
        ipMasked: '192.168.1.***',
        userAgent: 'Mozilla/5.0',
        createdAt: '2026-12-17T08:00:00Z',
        lastActiveAt: '2026-12-17T09:00:00Z',
        endedAt: null,
        endReason: null,
      },
    ];
    vi.mocked(mockRepository.getSessions!).mockResolvedValueOnce({
      success: true,
      data: mockSessions,
    });

    const sessions = await authService.getSessions();
    expect(sessions).toEqual(mockSessions);

    await authService.revokeSession('sess-2');
    expect(mockRepository.revokeSession).toHaveBeenCalledWith('sess-2');

    const revoked = await authService.revokeOtherSessions();
    expect(revoked).toEqual({ revokedCount: 2 });
  });

  it('should end the local session on remote revocation without calling logout API, ignoring other sessions', () => {
    const token = `h.${btoa(JSON.stringify({ sub: 'u-1', sessionId: 'sess-mine' }))}.s`;
    TokenStorage.saveAuthSession(token, 'refresh', {
      id: 'u-1',
      email: 'a@lyora.com',
      fullName: 'A',
      role: 'CLIENT',
    });
    const queryClient = new QueryClient();
    queryClient.setQueryData(['posts'], [1]);
    vi.mocked(mockRepository.logout).mockClear();

    expect(authService.endRevokedSession('sess-other', { queryClient })).toBe(false);
    expect(TokenStorage.getAccessToken()).toBe(token);

    expect(authService.endRevokedSession('sess-mine', { queryClient })).toBe(true);
    expect(TokenStorage.getAccessToken()).toBeNull();
    expect(TokenStorage.getRefreshToken()).toBeNull();
    expect(queryClient.getQueryData(['posts'])).toBeUndefined();
    expect(mockRepository.logout).not.toHaveBeenCalled();
  });

  it('should optimistically clear session and QueryClient immediately while sending logout API in background with snapshotted token', () => {
    TokenStorage.saveAuthSession('snap_access_token', 'snap_refresh_token', {
      id: 'u-opt',
      email: 'opt@lyora.com',
      fullName: 'Optimistic User',
      role: 'CLIENT',
    });

    const queryClient = new QueryClient();
    queryClient.setQueryData(['posts', 'list'], [{ id: 'p-1' }]);
    const cancelSpy = vi.spyOn(queryClient, 'cancelQueries');
    const clearSpy = vi.spyOn(queryClient, 'clear');

    // API logout treo vô hạn nhưng logoutOptimistic() vẫn phải hoàn tất ngay lập tức
    vi.mocked(mockRepository.logout).mockReturnValueOnce(new Promise(() => {}));
    const disconnectSpy = vi.spyOn(webSocketService, 'disconnect').mockImplementation(() => {});

    authService.logoutOptimistic({ queryClient });

    expect(mockRepository.logout).toHaveBeenCalledTimes(1);
    expect(mockRepository.logout).toHaveBeenCalledWith('snap_access_token');
    expect(authService.hasActiveSession()).toBe(false);
    expect(TokenStorage.getAccessToken()).toBeNull();
    expect(TokenStorage.getRefreshToken()).toBeNull();
    expect(TokenStorage.getUser()).toBeNull();
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    expect(disconnectSpy).toHaveBeenCalled();
  });

  it('should ignore stale in-flight refreshSession() response resolving after logoutOptimistic()', async () => {
    TokenStorage.saveAuthSession('old_access', 'old_refresh', {
      id: 'u-1',
      email: 'test@lyora.com',
      fullName: 'Test User',
      role: 'CLIENT',
    });

    let resolveRefresh!: (value: unknown) => void;
    vi.mocked(mockRepository.refreshToken).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRefresh = resolve;
        }) as never,
    );

    const refreshPromise = authService.refreshSession(true);

    // Đăng xuất lạc quan trong khi refresh cũ chưa hoàn tất
    authService.logoutOptimistic();
    expect(authService.hasActiveSession()).toBe(false);

    // Khi refresh cũ trả về sau lúc đăng xuất, tuyệt đối không ghi đè lại TokenStorage
    resolveRefresh({
      success: true,
      data: {
        accessToken: 'stale_new_access',
        refreshToken: 'stale_new_refresh',
        user: {
          id: 'u-1',
          email: 'test@lyora.com',
          fullName: 'Test User',
          role: 'CLIENT',
        },
      },
    });

    await expect(refreshPromise).resolves.toBeNull();
    expect(TokenStorage.getAccessToken()).toBeNull();
    expect(TokenStorage.getRefreshToken()).toBeNull();
    expect(authService.hasActiveSession()).toBe(false);
  });

  it('should skip proactive refresh after login() when access token JWT is fresh, while allowing force=true', async () => {
    const expSec = Math.floor(Date.now() / 1000) + 7 * 24 * 3600;
    const freshAccessJwt = `h.${btoa(JSON.stringify({ sub: 'u-1', exp: expSec })).replace(/=+$/, '')}.s`;
    vi.mocked(mockRepository.login).mockResolvedValueOnce({
      success: true,
      data: {
        accessToken: freshAccessJwt,
        refreshToken: 'fresh_refresh',
        user: {
          id: 'u-1',
          email: 'test@lyora.com',
          fullName: 'Test User',
          role: 'CLIENT',
        },
      },
    });
    vi.mocked(mockRepository.refreshToken).mockResolvedValueOnce({
      success: true,
      data: {
        accessToken: 'forced_access_jwt',
        refreshToken: 'forced_refresh_jwt',
        user: {
          id: 'u-1',
          email: 'test@lyora.com',
          fullName: 'Test User',
          role: 'CLIENT',
        },
      },
    });

    await authService.login({ email: 'test@lyora.com', password: 'password123' });

    const skipped = await authService.refreshSession();
    expect(mockRepository.refreshToken).not.toHaveBeenCalled();
    expect(skipped?.accessToken).toBe(freshAccessJwt);

    const forced = await authService.refreshSession(true);
    expect(mockRepository.refreshToken).toHaveBeenCalledTimes(1);
    expect(forced?.accessToken).toBe('forced_access_jwt');
  });

  it('should skip non-forced refresh when JWT still has more than 15 minutes remaining even past cooldown, and refresh when expiring soon', async () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const freshJwt = `h.${btoa(JSON.stringify({ sub: 'u-1', exp: nowSec + 3600 })).replace(/=+$/, '')}.s`;
    const expiringJwt = `h.${btoa(JSON.stringify({ sub: 'u-1', exp: nowSec + 5 * 60 })).replace(/=+$/, '')}.s`;

    TokenStorage.saveAuthSession(freshJwt, 'rt_fresh', {
      id: 'u-1',
      email: 'test@lyora.com',
      fullName: 'Test User',
      role: 'CLIENT',
    });
    await authService.refreshSession();
    expect(mockRepository.refreshToken).not.toHaveBeenCalled();

    TokenStorage.saveAuthSession(expiringJwt, 'rt_expiring', {
      id: 'u-1',
      email: 'test@lyora.com',
      fullName: 'Test User',
      role: 'CLIENT',
    });
    vi.mocked(mockRepository.refreshToken).mockResolvedValueOnce({
      success: true,
      data: {
        accessToken: freshJwt,
        refreshToken: 'rt_new',
        user: {
          id: 'u-1',
          email: 'test@lyora.com',
          fullName: 'Test User',
          role: 'CLIENT',
        },
      },
    });
    const refreshed = await authService.refreshSession();
    expect(mockRepository.refreshToken).toHaveBeenCalledTimes(1);
    expect(refreshed?.refreshToken).toBe('rt_new');
  });
});
