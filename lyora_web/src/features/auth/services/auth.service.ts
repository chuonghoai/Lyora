import type { QueryClient } from '@tanstack/react-query';
import {
  clearClientSessionArtifacts,
  clearClientSessionDataSync,
  getSessionIdFromToken,
  isApiError,
  logger,
  TokenStorage,
} from '@/core';
import { authRepository, type IAuthRepository } from '../repositories/auth.repository';
import type {
  AuthSession,
  ChangePasswordPayload,
  ChangePasswordResponse,
  LoginCredentials,
  OtpSentResponse,
  RegisterCredentials,
  ResetPasswordPayload,
  RevokeOtherSessionsResponse,
  SendOtpPayload,
  UserSessionItem,
  VerifyForgotOtpPayload,
  VerifyForgotOtpResponse,
} from '../types/auth.types';

export interface IAuthService {
  login(credentials: LoginCredentials): Promise<AuthSession>;
  register(credentials: RegisterCredentials): Promise<AuthSession>;
  sendRegisterOtp(payload: SendOtpPayload): Promise<OtpSentResponse>;
  sendForgotPasswordOtp(payload: SendOtpPayload): Promise<OtpSentResponse>;
  verifyForgotPasswordOtp(payload: VerifyForgotOtpPayload): Promise<VerifyForgotOtpResponse>;
  resetPassword(payload: ResetPasswordPayload): Promise<void>;
  changePassword(payload: ChangePasswordPayload): Promise<ChangePasswordResponse>;
  getSessions(): Promise<UserSessionItem[]>;
  revokeSession(sessionId: string): Promise<void>;
  revokeOtherSessions(): Promise<RevokeOtherSessionsResponse>;
  refreshSession(force?: boolean): Promise<AuthSession | null>;
  logoutOptimistic(options?: { queryClient?: QueryClient }): void;
  endRevokedSession(sessionId: string, options?: { queryClient?: QueryClient }): boolean;
  logout(options?: { queryClient?: QueryClient }): Promise<void>;
  getCurrentSession(): AuthSession | null;
  hasActiveSession(): boolean;
}

const REFRESH_COOLDOWN_MS = 5000;

export class AuthService implements IAuthService {
  private repository: IAuthRepository;
  private refreshInFlight: Promise<AuthSession | null> | null = null;
  private lastRefreshAt = 0;
  private sessionEpoch = 0;

  constructor(repository: IAuthRepository = authRepository) {
    this.repository = repository;
  }

  async login(credentials: LoginCredentials): Promise<AuthSession> {
    const response = await this.repository.login(credentials);
    const { accessToken, refreshToken, user } = response.data;

    this.sessionEpoch += 1;
    TokenStorage.saveAuthSession(accessToken, refreshToken, user);

    return {
      accessToken,
      refreshToken,
      user,
    };
  }

  async register(credentials: RegisterCredentials): Promise<AuthSession> {
    const response = await this.repository.register(credentials);
    const { accessToken, refreshToken, user } = response.data;

    this.sessionEpoch += 1;
    TokenStorage.saveAuthSession(accessToken, refreshToken, user);

    return {
      accessToken,
      refreshToken,
      user,
    };
  }

  async sendRegisterOtp(payload: SendOtpPayload): Promise<OtpSentResponse> {
    const response = await this.repository.sendRegisterOtp(payload);
    return response.data;
  }

  async sendForgotPasswordOtp(payload: SendOtpPayload): Promise<OtpSentResponse> {
    const response = await this.repository.sendForgotPasswordOtp(payload);
    return response.data;
  }

  async verifyForgotPasswordOtp(
    payload: VerifyForgotOtpPayload,
  ): Promise<VerifyForgotOtpResponse> {
    const response = await this.repository.verifyForgotPasswordOtp(payload);
    return response.data;
  }

  async resetPassword(payload: ResetPasswordPayload): Promise<void> {
    await this.repository.resetPassword(payload);
  }

  async changePassword(payload: ChangePasswordPayload): Promise<ChangePasswordResponse> {
    if (!this.repository.changePassword) {
      throw new Error('Chức năng đổi mật khẩu hiện chưa khả dụng.');
    }
    const response = await this.repository.changePassword(payload);
    return response.data;
  }

  async getSessions(): Promise<UserSessionItem[]> {
    if (!this.repository.getSessions) {
      return [];
    }
    const response = await this.repository.getSessions();
    return Array.isArray(response.data) ? response.data : [];
  }

  async revokeSession(sessionId: string): Promise<void> {
    if (!this.repository.revokeSession) {
      throw new Error('Chức năng quản lý phiên đăng nhập hiện chưa khả dụng.');
    }
    await this.repository.revokeSession(sessionId);
  }

  async revokeOtherSessions(): Promise<RevokeOtherSessionsResponse> {
    if (!this.repository.revokeOtherSessions) {
      throw new Error('Chức năng quản lý phiên đăng nhập hiện chưa khả dụng.');
    }
    const response = await this.repository.revokeOtherSessions();
    return response.data;
  }

  async refreshSession(force: boolean = false): Promise<AuthSession | null> {
    const refreshToken = TokenStorage.getRefreshToken();
    if (!refreshToken) {
      return null;
    }

    const now = Date.now();
    if (!force && now - this.lastRefreshAt < REFRESH_COOLDOWN_MS) {
      return this.getCurrentSession();
    }

    if (this.refreshInFlight) {
      return this.refreshInFlight;
    }

    const epoch = this.sessionEpoch;
    this.refreshInFlight = (async () => {
      try {
        const response = await this.repository.refreshToken(refreshToken);
        if (epoch !== this.sessionEpoch) {
          return null;
        }
        const { accessToken, refreshToken: nextRefreshToken, user } = response.data;
        const resolvedRefresh = nextRefreshToken || refreshToken;
        TokenStorage.saveAuthSession(accessToken, resolvedRefresh, user);
        this.lastRefreshAt = Date.now();

        return {
          accessToken,
          refreshToken: resolvedRefresh,
          user,
        };
      } catch (err) {
        if (epoch !== this.sessionEpoch) {
          return null;
        }
        if (isApiError(err) && (err.statusCode === 401 || err.statusCode === 403)) {
          this.lastRefreshAt = 0;
          clearClientSessionArtifacts();
          TokenStorage.clearAuth();
          return null;
        }
        logger.warn('AuthService', 'Silent token refresh deferred due to network/server unavailability.', err);
        return this.getCurrentSession();
      } finally {
        if (epoch === this.sessionEpoch) {
          this.refreshInFlight = null;
        }
      }
    })();

    return this.refreshInFlight;
  }

  logoutOptimistic(options?: { queryClient?: QueryClient }): void {
    const accessToken = TokenStorage.getAccessToken();
    this.sessionEpoch += 1;
    this.lastRefreshAt = 0;
    this.refreshInFlight = null;

    if (accessToken && accessToken.trim().length > 0) {
      try {
        void Promise.resolve(this.repository.logout(accessToken)).catch((err) => {
          logger.warn('AuthService', 'Background logout API request failed.', err);
        });
      } catch (err) {
        logger.warn('AuthService', 'Background logout API dispatch failed.', err);
      }
    }

    clearClientSessionDataSync(options);
  }

  /**
   * Kết thúc phiên cục bộ khi máy chủ báo phiên đã bị thu hồi (không gọi lại API logout).
   * Bỏ qua nếu trình duyệt đã chuyển sang một phiên đăng nhập khác.
   */
  endRevokedSession(sessionId: string, options?: { queryClient?: QueryClient }): boolean {
    const accessToken = TokenStorage.getAccessToken();
    if (accessToken && getSessionIdFromToken(accessToken) !== sessionId) {
      return false;
    }
    this.sessionEpoch += 1;
    this.lastRefreshAt = 0;
    this.refreshInFlight = null;
    clearClientSessionDataSync(options);
    return true;
  }

  async logout(options?: { queryClient?: QueryClient }): Promise<void> {
    this.logoutOptimistic(options);
  }

  getCurrentSession(): AuthSession | null {
    const accessToken = TokenStorage.getAccessToken();
    const refreshToken = TokenStorage.getRefreshToken();
    const user = TokenStorage.getUser();

    if (!accessToken || !refreshToken || !user) {
      return null;
    }

    return {
      accessToken,
      refreshToken,
      user,
    };
  }

  hasActiveSession(): boolean {
    return TokenStorage.hasToken();
  }
}

export const authService = new AuthService();
