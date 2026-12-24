import {
  apiClient,
  CORE_CONSTANTS,
  type ApiResponse,
  type LoginResponseData,
  type UserProfile,
} from '@/core';
import type {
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

export interface IAuthRepository {
  login(credentials: LoginCredentials): Promise<ApiResponse<LoginResponseData>>;
  register(credentials: RegisterCredentials): Promise<ApiResponse<LoginResponseData>>;
  sendRegisterOtp(payload: SendOtpPayload): Promise<ApiResponse<OtpSentResponse>>;
  sendForgotPasswordOtp(payload: SendOtpPayload): Promise<ApiResponse<OtpSentResponse>>;
  verifyForgotPasswordOtp(payload: VerifyForgotOtpPayload): Promise<ApiResponse<VerifyForgotOtpResponse>>;
  resetPassword(payload: ResetPasswordPayload): Promise<ApiResponse<{ success: boolean }>>;
  refreshToken(refreshToken: string): Promise<ApiResponse<LoginResponseData>>;
  logout(accessToken?: string): Promise<ApiResponse<{ loggedOut: boolean }>>;
  getMe(): Promise<ApiResponse<UserProfile>>;
  changePassword?(payload: ChangePasswordPayload): Promise<ApiResponse<ChangePasswordResponse>>;
  getSessions?(): Promise<ApiResponse<UserSessionItem[]>>;
  revokeSession?(sessionId: string): Promise<ApiResponse<{ revoked?: boolean }>>;
  revokeOtherSessions?(): Promise<ApiResponse<RevokeOtherSessionsResponse>>;
}

export class AuthRepository implements IAuthRepository {
  async login(credentials: LoginCredentials): Promise<ApiResponse<LoginResponseData>> {
    return apiClient.post<ApiResponse<LoginResponseData>, ApiResponse<LoginResponseData>>(
      CORE_CONSTANTS.API_ENDPOINTS.AUTH_LOGIN,
      credentials,
    );
  }

  async register(credentials: RegisterCredentials): Promise<ApiResponse<LoginResponseData>> {
    return apiClient.post<ApiResponse<LoginResponseData>, ApiResponse<LoginResponseData>>(
      CORE_CONSTANTS.API_ENDPOINTS.AUTH_REGISTER,
      credentials,
    );
  }

  async sendRegisterOtp(payload: SendOtpPayload): Promise<ApiResponse<OtpSentResponse>> {
    return apiClient.post<ApiResponse<OtpSentResponse>, ApiResponse<OtpSentResponse>>(
      CORE_CONSTANTS.API_ENDPOINTS.AUTH_REGISTER_SEND_OTP,
      payload,
    );
  }

  async sendForgotPasswordOtp(payload: SendOtpPayload): Promise<ApiResponse<OtpSentResponse>> {
    return apiClient.post<ApiResponse<OtpSentResponse>, ApiResponse<OtpSentResponse>>(
      CORE_CONSTANTS.API_ENDPOINTS.AUTH_FORGOT_PASSWORD_SEND_OTP,
      payload,
    );
  }

  async verifyForgotPasswordOtp(
    payload: VerifyForgotOtpPayload,
  ): Promise<ApiResponse<VerifyForgotOtpResponse>> {
    return apiClient.post<ApiResponse<VerifyForgotOtpResponse>, ApiResponse<VerifyForgotOtpResponse>>(
      CORE_CONSTANTS.API_ENDPOINTS.AUTH_FORGOT_PASSWORD_VERIFY_OTP,
      payload,
    );
  }

  async resetPassword(payload: ResetPasswordPayload): Promise<ApiResponse<{ success: boolean }>> {
    return apiClient.post<ApiResponse<{ success: boolean }>, ApiResponse<{ success: boolean }>>(
      CORE_CONSTANTS.API_ENDPOINTS.AUTH_FORGOT_PASSWORD_RESET,
      payload,
    );
  }

  async refreshToken(refreshToken: string): Promise<ApiResponse<LoginResponseData>> {
    return apiClient.post<ApiResponse<LoginResponseData>, ApiResponse<LoginResponseData>>(
      CORE_CONSTANTS.API_ENDPOINTS.AUTH_REFRESH,
      { refreshToken },
    );
  }

  async logout(accessToken?: string): Promise<ApiResponse<{ loggedOut: boolean }>> {
    return apiClient.post<ApiResponse<{ loggedOut: boolean }>, ApiResponse<{ loggedOut: boolean }>>(
      CORE_CONSTANTS.API_ENDPOINTS.AUTH_LOGOUT,
      undefined,
      accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : undefined,
    );
  }

  async getMe(): Promise<ApiResponse<UserProfile>> {
    return apiClient.get<ApiResponse<UserProfile>, ApiResponse<UserProfile>>(
      CORE_CONSTANTS.API_ENDPOINTS.AUTH_ME,
    );
  }

  async changePassword(
    payload: ChangePasswordPayload,
  ): Promise<ApiResponse<ChangePasswordResponse>> {
    return apiClient.patch<
      ApiResponse<ChangePasswordResponse>,
      ApiResponse<ChangePasswordResponse>
    >(CORE_CONSTANTS.API_ENDPOINTS.AUTH_CHANGE_PASSWORD, payload);
  }

  async getSessions(): Promise<ApiResponse<UserSessionItem[]>> {
    return apiClient.get<ApiResponse<UserSessionItem[]>, ApiResponse<UserSessionItem[]>>(
      CORE_CONSTANTS.API_ENDPOINTS.AUTH_SESSIONS,
    );
  }

  async revokeSession(sessionId: string): Promise<ApiResponse<{ revoked?: boolean }>> {
    return apiClient.delete<
      ApiResponse<{ revoked?: boolean }>,
      ApiResponse<{ revoked?: boolean }>
    >(`${CORE_CONSTANTS.API_ENDPOINTS.AUTH_SESSIONS}/${encodeURIComponent(sessionId)}`);
  }

  async revokeOtherSessions(): Promise<ApiResponse<RevokeOtherSessionsResponse>> {
    return apiClient.delete<
      ApiResponse<RevokeOtherSessionsResponse>,
      ApiResponse<RevokeOtherSessionsResponse>
    >(CORE_CONSTANTS.API_ENDPOINTS.AUTH_SESSIONS);
  }
}

export const authRepository = new AuthRepository();
