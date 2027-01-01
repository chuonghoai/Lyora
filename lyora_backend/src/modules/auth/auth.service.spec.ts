import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { REDIS_TTL } from '../../common/constants/redis-keys.constant';
import { UserRole } from '../../common/enums/role.enum';
import { RedisService } from '../../redis/redis.service';
import { MailService } from '../mail/mail.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';

describe('AuthService Security & OTP Guards', () => {
  let authService: AuthService;
  let usersService: jest.Mocked<
    Pick<
      UsersService,
      | 'findByEmail'
      | 'createUser'
      | 'updatePassword'
      | 'findById'
      | 'updateProfile'
      | 'setOnlineStatus'
    >
  >;
  let redisService: jest.Mocked<
    Pick<
      RedisService,
      | 'getOtp'
      | 'delOtp'
      | 'incrementOtpAttempts'
      | 'getResetToken'
      | 'delResetToken'
      | 'setResetToken'
      | 'revokeAllUserSessions'
      | 'revokeOtherUserSessions'
      | 'revokeSession'
      | 'getSessionRecord'
      | 'getSessionRecordStrict'
      | 'listUserSessions'
      | 'listEndedSessions'
      | 'isSessionRevoked'
      | 'saveSession'
    >
  >;
  let jwtService: jest.Mocked<Pick<JwtService, 'signAsync' | 'verifyAsync'>>;

  const realtimeGateway = {
    terminateSessions: jest.fn(),
    emitToUser: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    usersService = {
      findByEmail: jest.fn(),
      createUser: jest.fn(),
      updatePassword: jest.fn(),
      findById: jest.fn(),
      updateProfile: jest.fn(),
      setOnlineStatus: jest.fn().mockResolvedValue(undefined),
    };

    jwtService = {
      signAsync: jest.fn().mockResolvedValue('signed-jwt'),
      verifyAsync: jest.fn(),
    };

    const configService = {
      get: jest.fn().mockReturnValue('test-secret'),
    } as unknown as ConfigService;

    redisService = {
      getOtp: jest.fn(),
      delOtp: jest.fn().mockResolvedValue(undefined),
      incrementOtpAttempts: jest.fn(),
      getResetToken: jest.fn(),
      delResetToken: jest.fn().mockResolvedValue(undefined),
      setResetToken: jest.fn().mockResolvedValue(undefined),
      revokeAllUserSessions: jest.fn().mockResolvedValue(['sess-a']),
      revokeOtherUserSessions: jest.fn().mockResolvedValue([]),
      revokeSession: jest.fn().mockResolvedValue(undefined),
      getSessionRecord: jest.fn().mockResolvedValue(null),
      getSessionRecordStrict: jest.fn().mockResolvedValue(null),
      listUserSessions: jest.fn().mockResolvedValue([]),
      listEndedSessions: jest.fn().mockResolvedValue([]),
      isSessionRevoked: jest.fn().mockResolvedValue(false),
      saveSession: jest.fn().mockResolvedValue(undefined),
    };

    const mailService = {
      sendOtpEmail: jest.fn(),
    } as unknown as MailService;

    authService = new AuthService(
      usersService as unknown as UsersService,
      jwtService as unknown as JwtService,
      configService,
      redisService as unknown as RedisService,
      mailService,
      realtimeGateway as unknown as RealtimeGateway,
    );
  });

  it('invalidates OTP after reaching MAX_OTP_ATTEMPTS on failed verification', async () => {
    redisService.getOtp.mockResolvedValue('123456');
    redisService.incrementOtpAttempts.mockResolvedValue(
      REDIS_TTL.MAX_OTP_ATTEMPTS,
    );

    await expect(
      authService.verifyForgotPasswordOtp({
        email: 'user@lyora.com',
        otp: '000000',
      }),
    ).rejects.toThrow(BadRequestException);

    expect(redisService.incrementOtpAttempts).toHaveBeenCalledWith(
      'forgot-password',
      'user@lyora.com',
    );
    expect(redisService.delOtp).toHaveBeenCalledWith(
      'forgot-password',
      'user@lyora.com',
    );
  });

  it('preserves registration OTP if user creation fails', async () => {
    redisService.getOtp.mockResolvedValue('654321');
    usersService.createUser.mockRejectedValue(new Error('DB transient error'));

    await expect(
      authService.register({
        email: 'new@lyora.com',
        password: 'password123',
        fullName: 'Test User',
        otp: '654321',
      }),
    ).rejects.toThrow('DB transient error');

    expect(redisService.delOtp).not.toHaveBeenCalled();
  });

  it('revokes all active user sessions after password reset', async () => {
    redisService.getResetToken.mockResolvedValue('valid-reset-token');
    usersService.findByEmail.mockResolvedValue({
      id: 'user-1',
      email: 'user@lyora.com',
      fullName: 'Test User',
      role: UserRole.CLIENT,
      isActive: true,
      passwordHash: 'hash',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await authService.resetPassword({
      email: 'user@lyora.com',
      resetToken: 'valid-reset-token',
      newPassword: 'newPassword123',
    });

    expect(result).toEqual({ success: true });
    expect(usersService.updatePassword).toHaveBeenCalledWith(
      'user-1',
      'newPassword123',
    );
    expect(redisService.delResetToken).toHaveBeenCalledWith('user@lyora.com');
    expect(redisService.revokeAllUserSessions).toHaveBeenCalledWith('user-1');
    expect(realtimeGateway.terminateSessions).toHaveBeenCalledWith(['sess-a']);
  });

  it('delegates profile update with phoneNumber, bio and location to UsersService', async () => {
    const updatedUser = {
      id: 'user-1',
      email: 'user@lyora.com',
      fullName: 'Người Dùng Mới',
      role: UserRole.CLIENT,
      isActive: true,
      phoneNumber: '0908123456',
      bio: 'Giới thiệu cá nhân',
      location: 'TP. Hồ Chí Minh',
      passwordHash: 'hash',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    usersService.updateProfile.mockResolvedValue(updatedUser);

    const res = await authService.updateProfile('user-1', {
      fullName: 'Người Dùng Mới',
      phoneNumber: '0908123456',
      bio: 'Giới thiệu cá nhân',
      location: 'TP. Hồ Chí Minh',
    });

    expect(usersService.updateProfile).toHaveBeenCalledWith('user-1', {
      fullName: 'Người Dùng Mới',
      phoneNumber: '0908123456',
      bio: 'Giới thiệu cá nhân',
      location: 'TP. Hồ Chí Minh',
    });
    expect(res.phoneNumber).toBe('0908123456');
  });

  it('throws ForbiddenException with ACCOUNT_LOCKED and lockReason details when locked user logs in', async () => {
    const lockedAt = new Date('2026-11-27T09:00:00.000Z');
    usersService.findByEmail.mockResolvedValue({
      id: 'user-locked',
      email: 'locked@lyora.com',
      fullName: 'Locked User',
      role: UserRole.CLIENT,
      isActive: false,
      isOnline: false,
      lockReason: 'Tài khoản vi phạm quy định cộng đồng',
      lockedAt,
      passwordHash: 'hash',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    try {
      await authService.login({
        email: 'locked@lyora.com',
        password: 'password123',
      });
      throw new Error('Expected ForbiddenException to be thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(ForbiddenException);
      const response = (error as ForbiddenException).getResponse() as {
        code?: string;
        details?: { lockReason?: string; lockedAt?: string | null };
      };
      expect(response.code).toBe('ACCOUNT_LOCKED');
      expect(response.details?.lockReason).toBe(
        'Tài khoản vi phạm quy định cộng đồng',
      );
      expect(response.details?.lockedAt).toBe(lockedAt.toISOString());
    }
  });

  it('marks user online on login and offline on logout', async () => {
    const passwordHash = await bcrypt.hash('password123', 4);
    usersService.findByEmail.mockResolvedValue({
      id: 'user-active',
      email: 'active@lyora.com',
      fullName: 'Active User',
      role: UserRole.CLIENT,
      isActive: true,
      isOnline: false,
      passwordHash,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const loginRes = await authService.login({
      email: 'active@lyora.com',
      password: 'password123',
    });

    expect(usersService.setOnlineStatus).toHaveBeenCalledWith(
      'user-active',
      true,
    );
    expect(loginRes.user.isOnline).toBe(true);

    const logoutRes = await authService.logout('user-active');
    expect(usersService.setOnlineStatus).toHaveBeenCalledWith(
      'user-active',
      false,
    );
    expect(logoutRes).toEqual({ loggedOut: true });
  });

  it('changes password after verifying current password and optionally revokes other sessions', async () => {
    const passwordHash = await bcrypt.hash('oldPass123', 4);
    const currentUser = {
      id: 'user-1',
      email: 'user@lyora.com',
      role: UserRole.CLIENT,
      sessionId: 'sess-current',
    };
    usersService.findById.mockResolvedValue({
      id: 'user-1',
      email: 'user@lyora.com',
      fullName: 'Test',
      role: UserRole.CLIENT,
      isActive: true,
      passwordHash,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as never);

    await expect(
      authService.changePassword(currentUser, {
        currentPassword: 'wrongPassword',
        newPassword: 'newPass456',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      authService.changePassword(currentUser, {
        currentPassword: 'oldPass123',
        newPassword: 'oldPass123',
      }),
    ).rejects.toThrow(BadRequestException);

    redisService.revokeOtherUserSessions.mockResolvedValueOnce(['s1', 's2']);
    const result = await authService.changePassword(currentUser, {
      currentPassword: 'oldPass123',
      newPassword: 'newPass456',
      revokeOtherSessions: true,
    });

    expect(usersService.updatePassword).toHaveBeenCalledWith(
      'user-1',
      'newPass456',
    );
    expect(redisService.revokeOtherUserSessions).toHaveBeenCalledWith(
      'user-1',
      'sess-current',
    );
    expect(result).toEqual({ changed: true, revokedOtherSessionsCount: 2 });
    expect(realtimeGateway.terminateSessions).toHaveBeenCalledWith([
      's1',
      's2',
    ]);
  });

  it('lists sorted masked sessions and revokes non-current sessions safely', async () => {
    redisService.listUserSessions.mockResolvedValueOnce([
      {
        sessionId: 'sess-older',
        refreshToken: 'r1',
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Safari/604.1',
        ip: '192.168.1.45',
        createdAt: '2026-12-01T10:00:00.000Z',
        lastActiveAt: '2026-12-01T12:00:00.000Z',
      },
      {
        sessionId: 'sess-current',
        refreshToken: 'r2',
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0 Safari/537.36',
        ip: '::ffff:10.0.0.12',
        createdAt: '2026-12-01T08:00:00.000Z',
        lastActiveAt: '2026-12-01T09:00:00.000Z',
      },
    ]);

    redisService.listEndedSessions.mockResolvedValueOnce([
      {
        sessionId: 'sess-ended',
        userAgent: null,
        ip: null,
        createdAt: '2026-11-01T08:00:00.000Z',
        lastActiveAt: '2026-11-01T09:00:00.000Z',
        endedAt: '2026-11-02T09:00:00.000Z',
        endReason: 'REVOKED',
      },
    ]);

    const sessions = await authService.getSessions('user-1', 'sess-current');
    expect(sessions.map((s) => s.status)).toEqual([
      'CURRENT',
      'ACTIVE',
      'ENDED',
    ]);
    expect(sessions[2].endReason).toBe('REVOKED');
    expect(sessions[0].sessionId).toBe('sess-current');
    expect(sessions[0].isCurrent).toBe(true);
    expect(sessions[0].ipMasked).toBe('10.0.0.***');
    expect(sessions[0].browser).toBe('Google Chrome');
    expect(sessions[0].os).toBe('Windows');
    expect(sessions[1].ipMasked).toBe('192.168.1.***');

    const currentUser = {
      id: 'user-1',
      email: 'user@lyora.com',
      role: UserRole.CLIENT,
      sessionId: 'sess-current',
    };
    await expect(
      authService.revokeSession(currentUser, 'sess-current'),
    ).rejects.toThrow(BadRequestException);

    redisService.getSessionRecord.mockResolvedValueOnce(null);
    await expect(
      authService.revokeSession(currentUser, 'sess-missing'),
    ).rejects.toThrow(NotFoundException);

    redisService.getSessionRecord.mockResolvedValueOnce({
      sessionId: 'sess-older',
      refreshToken: 'r1',
      userAgent: null,
      ip: null,
      createdAt: '2026-12-01T10:00:00.000Z',
      lastActiveAt: '2026-12-01T12:00:00.000Z',
    } as never);
    const revoked = await authService.revokeSession(currentUser, 'sess-older');
    expect(revoked).toEqual({ revoked: true, sessionId: 'sess-older' });
    expect(redisService.revokeSession).toHaveBeenCalledWith(
      'user-1',
      'sess-older',
    );
    expect(realtimeGateway.terminateSessions).toHaveBeenCalledWith([
      'sess-older',
    ]);
  });

  describe('refreshTokens rotation grace window & Redis outage safety', () => {
    const activeUser = {
      id: 'user-1',
      email: 'user@lyora.com',
      fullName: 'Active User',
      role: UserRole.CLIENT,
      isActive: true,
      isOnline: true,
      passwordHash: 'hash',
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
      updatedAt: new Date('2026-12-01T00:00:00.000Z'),
    };

    beforeEach(() => {
      jwtService.verifyAsync.mockResolvedValue({
        sub: 'user-1',
        email: 'user@lyora.com',
        role: UserRole.CLIENT,
        sessionId: 'sess-grace',
      });
      usersService.findById.mockResolvedValue(activeUser as never);
    });

    it('returns active RT2 without re-rotating when RT1 is retried within 30s grace window', async () => {
      redisService.getSessionRecordStrict.mockResolvedValueOnce({
        refreshToken: 'RT2',
        previousRefreshToken: 'RT1',
        previousRotatedAt: new Date(Date.now() - 5_000).toISOString(),
        userAgent: null,
        ip: null,
        createdAt: new Date().toISOString(),
        lastActiveAt: new Date().toISOString(),
      });

      const res = await authService.refreshTokens({ refreshToken: 'RT1' });
      expect(res.refreshToken).toBe('RT2');
      expect(res.accessToken).toBe('signed-jwt');
      expect(redisService.saveSession).not.toHaveBeenCalled();
    });

    it('rejects RT1 retry with 401 after 30s grace window expires', async () => {
      redisService.getSessionRecordStrict.mockResolvedValueOnce({
        refreshToken: 'RT2',
        previousRefreshToken: 'RT1',
        previousRotatedAt: new Date(Date.now() - 35_000).toISOString(),
        userAgent: null,
        ip: null,
        createdAt: new Date().toISOString(),
        lastActiveAt: new Date().toISOString(),
      });

      await expect(
        authService.refreshTokens({ refreshToken: 'RT1' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('rejects RT1 retry within grace window if session is revoked', async () => {
      redisService.getSessionRecordStrict.mockResolvedValueOnce({
        refreshToken: 'RT2',
        previousRefreshToken: 'RT1',
        previousRotatedAt: new Date(Date.now() - 2_000).toISOString(),
        userAgent: null,
        ip: null,
        createdAt: new Date().toISOString(),
        lastActiveAt: new Date().toISOString(),
      });
      redisService.isSessionRevoked.mockResolvedValueOnce(true);

      await expect(
        authService.refreshTokens({ refreshToken: 'RT1' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('rejects RT1 retry within grace window with 403 ACCOUNT_LOCKED when user is locked', async () => {
      redisService.getSessionRecordStrict.mockResolvedValueOnce({
        refreshToken: 'RT2',
        previousRefreshToken: 'RT1',
        previousRotatedAt: new Date(Date.now() - 2_000).toISOString(),
        userAgent: null,
        ip: null,
        createdAt: new Date().toISOString(),
        lastActiveAt: new Date().toISOString(),
      });
      usersService.findById.mockResolvedValueOnce({
        ...activeUser,
        isActive: false,
        lockReason: 'Vi phạm',
      } as never);

      await expect(
        authService.refreshTokens({ refreshToken: 'RT1' }),
      ).rejects.toThrow(ForbiddenException);
      expect(redisService.revokeSession).toHaveBeenCalledWith(
        'user-1',
        'sess-grace',
      );
    });

    it('throws 503 ServiceUnavailableException (not 401) when Redis lookup fails', async () => {
      redisService.getSessionRecordStrict.mockRejectedValueOnce(
        new Error('Redis session store unavailable'),
      );

      await expect(
        authService.refreshTokens({ refreshToken: 'RT1' }),
      ).rejects.toThrow(ServiceUnavailableException);
    });
  });
});
