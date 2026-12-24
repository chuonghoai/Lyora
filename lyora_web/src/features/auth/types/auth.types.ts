import type { UserProfile } from '@/core';

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterCredentials extends LoginCredentials {
  fullName: string;
  otp: string;
}

export interface SendOtpPayload {
  email: string;
}

export interface OtpSentResponse {
  email: string;
  cooldownSeconds: number;
}

export interface VerifyForgotOtpPayload {
  email: string;
  otp: string;
}

export interface VerifyForgotOtpResponse {
  resetToken: string;
}

export interface ResetPasswordPayload {
  email: string;
  resetToken: string;
  newPassword: string;
}

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  user: UserProfile;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
  revokeOtherSessions?: boolean;
}

export interface ChangePasswordResponse {
  changed: boolean;
  revokedOtherSessionsCount: number;
}

/** CURRENT: thiết bị này; ACTIVE: phiên khác còn hiệu lực; ENDED: lịch sử phiên. */
export type UserSessionStatus = 'CURRENT' | 'ACTIVE' | 'ENDED';
export type UserSessionEndReason = 'LOGOUT' | 'REVOKED' | 'EXPIRED';

export interface UserSessionItem {
  sessionId: string;
  status: UserSessionStatus;
  isCurrent: boolean;
  deviceLabel: string;
  browser: string;
  os: string;
  ipMasked: string | null;
  userAgent: string | null;
  createdAt: string | null;
  lastActiveAt: string | null;
  endedAt: string | null;
  endReason: UserSessionEndReason | null;
}

export interface RevokeOtherSessionsResponse {
  revokedCount: number;
}
