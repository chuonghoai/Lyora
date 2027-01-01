import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { randomInt, randomUUID } from 'crypto';
import { REDIS_TTL } from '../../common/constants/redis-keys.constant';
import { UserRole } from '../../common/enums/role.enum';
import {
  AuthenticatedUser,
  JwtPayload,
} from '../../common/interfaces/authenticated-user.interface';
import {
  RedisService,
  SessionEndReason,
  StoredSessionMetadata,
  StoredSessionRecord,
} from '../../redis/redis.service';
import { MailService } from '../mail/mail.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { User } from '../users/entities/user.entity';
import {
  buildAvatarViolation,
  buildCoverViolation,
  type ProfileMediaViolationDto,
} from '../users/dto/flag-profile-media-violation.dto';
import { UsersService } from '../users/users.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import {
  ResetPasswordDto,
  VerifyForgotPasswordOtpDto,
} from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';
import { SendOtpDto } from './dto/send-otp.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import {
  maskIpAddress,
  parseUserAgent,
  RequestSessionMeta,
} from './utils/session-device.util';

/** CURRENT: phiên đang gọi API; ACTIVE: phiên khác còn hiệu lực; ENDED: lịch sử. */
export type AuthSessionStatus = 'CURRENT' | 'ACTIVE' | 'ENDED';

export interface AuthSessionItemResponse {
  sessionId: string;
  status: AuthSessionStatus;
  isCurrent: boolean;
  deviceLabel: string;
  browser: string;
  os: string;
  ipMasked: string | null;
  userAgent: string | null;
  createdAt: string;
  lastActiveAt: string;
  endedAt: string | null;
  endReason: SessionEndReason | null;
}

export interface AuthTokenResponse {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    email: string;
    fullName: string;
    role: UserRole;
    phoneNumber?: string | null;
    bio?: string | null;
    location?: string | null;
    avatarUrl?: string | null;
    coverUrl?: string | null;
    avatarViolation?: ProfileMediaViolationDto | null;
    coverViolation?: ProfileMediaViolationDto | null;
    hometown?: string | null;
    workplace?: string | null;
    education?: string | null;
    website?: string | null;
    isActive?: boolean;
    isOnline?: boolean;
    createdAt?: Date;
  };
}

const REFRESH_ROTATION_GRACE_MS = 30_000;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
    private readonly mailService: MailService,
    private readonly realtimeGateway: RealtimeGateway,
  ) {}

  async sendRegisterOtp(
    dto: SendOtpDto,
  ): Promise<{ email: string; cooldownSeconds: number }> {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const existing = await this.usersService.findByEmail(normalizedEmail);
    if (existing) {
      throw new ConflictException('Email này đã được đăng ký trong hệ thống');
    }

    return this.issueAndSendOtp('register', normalizedEmail, 'REGISTER');
  }

  async register(
    dto: RegisterDto,
    sessionMeta?: RequestSessionMeta,
  ): Promise<AuthTokenResponse> {
    const normalizedEmail = dto.email.trim().toLowerCase();
    await this.verifyOtpOrThrow('register', normalizedEmail, dto.otp);

    const user = await this.usersService.createUser({
      email: normalizedEmail,
      password: dto.password,
      fullName: dto.fullName,
      role: UserRole.CLIENT,
    });

    await this.redisService.delOtp('register', normalizedEmail);

    return this.issueTokens(user, sessionMeta);
  }

  async login(
    dto: LoginDto,
    sessionMeta?: RequestSessionMeta,
  ): Promise<AuthTokenResponse> {
    const user = await this.usersService.findByEmail(dto.email, true);
    if (!user) {
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác');
    }

    if (!user.isActive) {
      throw new ForbiddenException({
        message: 'Tài khoản của bạn đã bị khóa.',
        error: 'Forbidden',
        code: 'ACCOUNT_LOCKED',
        details: {
          lockReason:
            user.lockReason?.trim() ||
            'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.',
          lockedAt: user.lockedAt ? user.lockedAt.toISOString() : null,
        },
      });
    }

    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );
    if (!isPasswordValid) {
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác');
    }

    return this.issueTokens(user, sessionMeta);
  }

  async sendForgotPasswordOtp(
    dto: SendOtpDto,
  ): Promise<{ email: string; cooldownSeconds: number }> {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await this.usersService.findByEmail(normalizedEmail);
    if (!user) {
      throw new NotFoundException(
        'Không tìm thấy tài khoản với địa chỉ email này',
      );
    }

    if (!user.isActive) {
      throw new ForbiddenException(
        'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên',
      );
    }

    return this.issueAndSendOtp(
      'forgot-password',
      normalizedEmail,
      'FORGOT_PASSWORD',
    );
  }

  private async issueAndSendOtp(
    action: 'register' | 'forgot-password',
    normalizedEmail: string,
    purpose: 'REGISTER' | 'FORGOT_PASSWORD',
  ): Promise<{ email: string; cooldownSeconds: number }> {
    const isCooldown = await this.redisService.isOtpInCooldown(
      action,
      normalizedEmail,
    );
    if (isCooldown) {
      throw new BadRequestException(
        'Vui lòng đợi 60 giây trước khi yêu cầu gửi lại mã OTP',
      );
    }

    const otp = randomInt(100000, 1000000).toString();
    await this.redisService.setOtp(action, normalizedEmail, otp);

    try {
      await this.mailService.sendOtpEmail(normalizedEmail, otp, purpose);
    } catch (err) {
      await Promise.all([
        this.redisService.delOtp(action, normalizedEmail),
        this.redisService.delOtpCooldown(action, normalizedEmail),
      ]);
      this.logger.error(
        `Failed to send ${purpose} OTP email to ${normalizedEmail}: ${(err as Error).message}`,
      );
      throw new ServiceUnavailableException(
        'Không thể gửi email xác thực lúc này. Vui lòng thử lại sau.',
      );
    }

    return {
      email: normalizedEmail,
      cooldownSeconds: REDIS_TTL.OTP_COOLDOWN_SECONDS,
    };
  }

  async verifyForgotPasswordOtp(
    dto: VerifyForgotPasswordOtpDto,
  ): Promise<{ resetToken: string }> {
    const normalizedEmail = dto.email.trim().toLowerCase();
    await this.verifyOtpOrThrow('forgot-password', normalizedEmail, dto.otp);

    await this.redisService.delOtp('forgot-password', normalizedEmail);

    const resetToken = randomUUID();
    await this.redisService.setResetToken(normalizedEmail, resetToken);

    return { resetToken };
  }

  private async verifyOtpOrThrow(
    action: 'register' | 'forgot-password',
    normalizedEmail: string,
    otp: string,
  ): Promise<void> {
    const storedOtp = await this.redisService.getOtp(action, normalizedEmail);
    if (!storedOtp) {
      throw new BadRequestException(
        'Mã xác thực OTP không chính xác hoặc đã hết hạn',
      );
    }

    if (storedOtp !== otp) {
      const attempts = await this.redisService.incrementOtpAttempts(
        action,
        normalizedEmail,
      );
      if (attempts >= REDIS_TTL.MAX_OTP_ATTEMPTS) {
        await this.redisService.delOtp(action, normalizedEmail);
        throw new BadRequestException(
          'Bạn đã nhập sai mã OTP quá số lần cho phép. Vui lòng yêu cầu gửi lại mã mới.',
        );
      }
      throw new BadRequestException(
        'Mã xác thực OTP không chính xác hoặc đã hết hạn',
      );
    }
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ success: boolean }> {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const storedToken = await this.redisService.getResetToken(normalizedEmail);
    if (!storedToken || storedToken !== dto.resetToken) {
      throw new BadRequestException(
        'Mã xác thực đặt lại mật khẩu không hợp lệ hoặc đã hết hạn',
      );
    }

    const user = await this.usersService.findByEmail(normalizedEmail);
    if (!user) {
      throw new NotFoundException('Không tìm thấy thông tin tài khoản');
    }

    await this.usersService.updatePassword(user.id, dto.newPassword);
    const [revokedSessionIds] = await Promise.all([
      this.redisService.revokeAllUserSessions(user.id),
      this.redisService.delResetToken(normalizedEmail),
    ]);
    this.realtimeGateway.terminateSessions(revokedSessionIds);

    return { success: true };
  }

  async refreshTokens(
    dto: RefreshTokenDto,
    sessionMeta?: RequestSessionMeta,
  ): Promise<AuthTokenResponse> {
    const refreshSecret = this.configService.get<string>('jwt.refreshSecret');
    let payload: JwtPayload;

    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(
        dto.refreshToken,
        {
          secret: refreshSecret,
        },
      );
    } catch {
      throw new UnauthorizedException(
        'Refresh token không hợp lệ hoặc đã hết hạn',
      );
    }

    if (!payload.sessionId) {
      throw new UnauthorizedException('Phiên làm việc không hợp lệ');
    }

    let storedRecord: StoredSessionRecord | null;
    try {
      storedRecord =
        typeof this.redisService.getSessionRecordStrict === 'function'
          ? await this.redisService.getSessionRecordStrict(
              payload.sub,
              payload.sessionId,
            )
          : await this.redisService.getSessionRecord(
              payload.sub,
              payload.sessionId,
            );
    } catch (err) {
      this.logger.warn(
        `Không thể đọc phiên ${payload.sessionId} từ Redis: ${(err as Error).message}`,
      );
      throw new ServiceUnavailableException(
        'Hệ thống xác thực đang tạm bận, vui lòng thử lại sau.',
      );
    }
    if (!storedRecord) {
      throw new UnauthorizedException(
        'Phiên đăng nhập đã bị thu hồi hoặc hết hạn',
      );
    }

    const isExactMatch = storedRecord.refreshToken === dto.refreshToken;
    if (!isExactMatch) {
      const rotatedAtMs = storedRecord.previousRotatedAt
        ? Date.parse(storedRecord.previousRotatedAt)
        : NaN;
      const elapsedSinceRotation = Date.now() - rotatedAtMs;
      const withinGraceWindow =
        typeof storedRecord.previousRefreshToken === 'string' &&
        storedRecord.previousRefreshToken === dto.refreshToken &&
        Number.isFinite(rotatedAtMs) &&
        elapsedSinceRotation >= 0 &&
        elapsedSinceRotation <= REFRESH_ROTATION_GRACE_MS;

      if (!withinGraceWindow) {
        throw new UnauthorizedException(
          'Phiên đăng nhập đã bị thu hồi hoặc hết hạn',
        );
      }

      if (await this.redisService.isSessionRevoked(payload.sessionId)) {
        throw new UnauthorizedException(
          'Phiên đăng nhập đã bị thu hồi hoặc hết hạn',
        );
      }

      const user = await this.usersService.findById(payload.sub);
      if (!user.isActive) {
        await this.redisService.revokeSession(payload.sub, payload.sessionId);
        throw new ForbiddenException({
          message: 'Tài khoản của bạn đã bị khóa.',
          error: 'Forbidden',
          code: 'ACCOUNT_LOCKED',
          details: {
            lockReason:
              user.lockReason?.trim() ||
              'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.',
            lockedAt: user.lockedAt ? user.lockedAt.toISOString() : null,
          },
        });
      }

      const accessSecret = this.configService.get<string>('jwt.accessSecret');
      const accessPayload: JwtPayload = {
        sub: user.id,
        email: user.email,
        role: user.role,
        sessionId: payload.sessionId,
      };
      const accessToken = await this.jwtService.signAsync(accessPayload, {
        secret: accessSecret,
        expiresIn: REDIS_TTL.DEFAULT_ACCESS_TOKEN_SECONDS,
      });

      if (await this.redisService.isSessionRevoked(payload.sessionId)) {
        throw new UnauthorizedException(
          'Phiên đăng nhập đã bị thu hồi hoặc hết hạn',
        );
      }

      return {
        accessToken,
        refreshToken: storedRecord.refreshToken,
        user: this.buildAuthUserResponse(user),
      };
    }

    const user = await this.usersService.findById(payload.sub);
    if (!user.isActive) {
      await this.redisService.revokeSession(payload.sub, payload.sessionId);
      throw new ForbiddenException({
        message: 'Tài khoản của bạn đã bị khóa.',
        error: 'Forbidden',
        code: 'ACCOUNT_LOCKED',
        details: {
          lockReason:
            user.lockReason?.trim() ||
            'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.',
          lockedAt: user.lockedAt ? user.lockedAt.toISOString() : null,
        },
      });
    }

    const nowIso = new Date().toISOString();
    const isLegacyCreatedAt =
      storedRecord.createdAt === new Date(0).toISOString();
    // Giữ nguyên sessionId khi xoay vòng token để một lần đăng nhập luôn là một phiên.
    const tokens = await this.issueTokens(
      user,
      {
        userAgent: sessionMeta?.userAgent ?? storedRecord.userAgent,
        ip: sessionMeta?.ip ?? storedRecord.ip,
        createdAt: isLegacyCreatedAt ? nowIso : storedRecord.createdAt,
        lastActiveAt: nowIso,
        previousRefreshToken: storedRecord.refreshToken,
        previousRotatedAt: nowIso,
      },
      payload.sessionId,
    );

    // Phiên có thể bị thu hồi đúng lúc đang refresh: không để phiên "sống lại".
    if (await this.redisService.isSessionRevoked(payload.sessionId)) {
      await this.redisService.revokeSession(payload.sub, payload.sessionId);
      throw new UnauthorizedException(
        'Phiên đăng nhập đã bị thu hồi hoặc hết hạn',
      );
    }
    return tokens;
  }

  async logout(
    userId: string,
    accessToken?: string,
    sessionId?: string,
  ): Promise<{ loggedOut: boolean }> {
    const tasks: Array<Promise<void>> = [];

    if (accessToken) {
      const decoded = this.jwtService.decode<JwtPayload>(accessToken);
      const nowSeconds = Math.floor(Date.now() / 1000);
      const remainingTtl =
        decoded && decoded.exp
          ? Math.max(1, decoded.exp - nowSeconds)
          : REDIS_TTL.DEFAULT_ACCESS_TOKEN_SECONDS;

      tasks.push(this.redisService.blacklistToken(accessToken, remainingTtl));
    }

    if (sessionId) {
      tasks.push(this.redisService.revokeSession(userId, sessionId, 'LOGOUT'));
    }

    if (typeof this.usersService.setOnlineStatus === 'function') {
      tasks.push(this.usersService.setOnlineStatus(userId, false));
    }

    if (tasks.length > 0) {
      await Promise.all(tasks);
    }
    if (sessionId) {
      this.realtimeGateway.terminateSessions([sessionId]);
    }
    this.notifySessionsUpdated(userId);

    return { loggedOut: true };
  }

  async getProfile(userId: string) {
    const user = await this.usersService.findById(userId);
    return {
      ...user,
      avatarViolation: buildAvatarViolation(user),
      coverViolation: buildCoverViolation(user),
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const user = await this.usersService.updateProfile(userId, dto);
    return {
      ...user,
      avatarViolation: buildAvatarViolation(user),
      coverViolation: buildCoverViolation(user),
    };
  }

  async changePassword(
    currentUser: AuthenticatedUser,
    dto: ChangePasswordDto,
  ): Promise<{ changed: true; revokedOtherSessionsCount: number }> {
    const user = await this.usersService.findById(currentUser.id, true);
    const isCurrentPasswordValid = await bcrypt.compare(
      dto.currentPassword,
      user.passwordHash,
    );
    if (!isCurrentPasswordValid) {
      throw new BadRequestException('Mật khẩu hiện tại không chính xác');
    }

    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException(
        'Mật khẩu mới không được trùng với mật khẩu hiện tại',
      );
    }

    await this.usersService.updatePassword(user.id, dto.newPassword);

    let revokedOtherSessionsCount = 0;
    if (dto.revokeOtherSessions) {
      revokedOtherSessionsCount =
        await this.revokeOtherSessionsAndNotify(currentUser);
    }

    return {
      changed: true,
      revokedOtherSessionsCount,
    };
  }

  async getSessions(
    userId: string,
    currentSessionId?: string,
  ): Promise<AuthSessionItemResponse[]> {
    const activeSessions = await this.redisService.listUserSessions(userId);
    const endedSessions = await this.redisService.listEndedSessions(
      userId,
      activeSessions.map((session) => session.sessionId),
    );

    const activeItems = activeSessions
      .map((session): AuthSessionItemResponse => {
        const parsed = parseUserAgent(session.userAgent);
        const isCurrent = Boolean(
          currentSessionId && session.sessionId === currentSessionId,
        );
        return {
          sessionId: session.sessionId,
          status: isCurrent ? 'CURRENT' : 'ACTIVE',
          isCurrent,
          deviceLabel: parsed.deviceLabel,
          browser: parsed.browser,
          os: parsed.os,
          ipMasked: maskIpAddress(session.ip),
          userAgent: session.userAgent,
          createdAt: session.createdAt,
          lastActiveAt: session.lastActiveAt,
          endedAt: null,
          endReason: null,
        };
      })
      .sort((a, b) => {
        if (a.isCurrent !== b.isCurrent) {
          return a.isCurrent ? -1 : 1;
        }
        return (
          new Date(b.lastActiveAt).getTime() -
          new Date(a.lastActiveAt).getTime()
        );
      });

    const endedItems = endedSessions.map((session): AuthSessionItemResponse => {
      const parsed = parseUserAgent(session.userAgent);
      return {
        sessionId: session.sessionId,
        status: 'ENDED',
        isCurrent: false,
        deviceLabel: parsed.deviceLabel,
        browser: parsed.browser,
        os: parsed.os,
        ipMasked: maskIpAddress(session.ip),
        userAgent: session.userAgent,
        createdAt: session.createdAt,
        lastActiveAt: session.lastActiveAt,
        endedAt: session.endedAt,
        endReason: session.endReason,
      };
    });

    return [...activeItems, ...endedItems];
  }

  async revokeSession(
    currentUser: AuthenticatedUser,
    sessionId: string,
  ): Promise<{ revoked: true; sessionId: string }> {
    if (currentUser.sessionId && sessionId === currentUser.sessionId) {
      throw new BadRequestException(
        'Không thể thu hồi phiên đăng nhập hiện tại. Vui lòng sử dụng chức năng đăng xuất.',
      );
    }

    const existing = await this.redisService.getSessionRecord(
      currentUser.id,
      sessionId,
    );
    if (!existing) {
      throw new NotFoundException('Không tìm thấy phiên đăng nhập');
    }

    await this.redisService.revokeSession(currentUser.id, sessionId);
    this.realtimeGateway.terminateSessions([sessionId]);
    this.notifySessionsUpdated(currentUser.id);
    return { revoked: true, sessionId };
  }

  async revokeOtherSessions(
    currentUser: AuthenticatedUser,
  ): Promise<{ revokedCount: number }> {
    return {
      revokedCount: await this.revokeOtherSessionsAndNotify(currentUser),
    };
  }

  private async revokeOtherSessionsAndNotify(
    currentUser: AuthenticatedUser,
  ): Promise<number> {
    const revokedIds = await this.redisService.revokeOtherUserSessions(
      currentUser.id,
      currentUser.sessionId,
    );
    this.realtimeGateway.terminateSessions(revokedIds);
    this.notifySessionsUpdated(currentUser.id);
    return revokedIds.length;
  }

  /** Báo các thiết bị còn lại làm mới danh sách phiên đang mở. */
  private notifySessionsUpdated(userId: string): void {
    this.realtimeGateway.emitToUser(userId, 'session.updated', {});
  }

  private async issueTokens(
    user: User,
    sessionMeta?: StoredSessionMetadata,
    existingSessionId?: string,
  ): Promise<AuthTokenResponse> {
    const sessionId = existingSessionId ?? randomUUID();
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      sessionId,
    };

    const accessSecret = this.configService.get<string>('jwt.accessSecret');
    const refreshSecret = this.configService.get<string>('jwt.refreshSecret');

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: accessSecret,
        expiresIn: REDIS_TTL.DEFAULT_ACCESS_TOKEN_SECONDS,
      }),
      this.jwtService.signAsync(payload, {
        secret: refreshSecret,
        expiresIn: REDIS_TTL.DEFAULT_REFRESH_TOKEN_SECONDS,
      }),
    ]);

    if (typeof this.usersService.setOnlineStatus === 'function') {
      await this.usersService.setOnlineStatus(user.id, true);
    }

    await this.redisService.saveSession(
      user.id,
      sessionId,
      refreshToken,
      REDIS_TTL.DEFAULT_REFRESH_TOKEN_SECONDS,
      sessionMeta,
    );
    if (!existingSessionId) {
      this.notifySessionsUpdated(user.id);
    }

    return {
      accessToken,
      refreshToken,
      user: this.buildAuthUserResponse(user),
    };
  }

  private buildAuthUserResponse(user: User): AuthTokenResponse['user'] {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      phoneNumber: user.phoneNumber ?? null,
      bio: user.bio ?? null,
      location: user.location ?? null,
      avatarUrl: user.avatarUrl ?? null,
      coverUrl: user.coverUrl ?? null,
      avatarViolation: buildAvatarViolation(user),
      coverViolation: buildCoverViolation(user),
      hometown: user.hometown ?? null,
      workplace: user.workplace ?? null,
      education: user.education ?? null,
      website: user.website ?? null,
      isActive: user.isActive,
      isOnline: true,
      createdAt: user.createdAt,
    };
  }
}
