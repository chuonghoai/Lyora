import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { AuthService } from './auth.service';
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
import { extractRequestSessionMeta } from './utils/session-device.util';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @Post('register/send-otp')
  @ResponseMessage('Mã xác thực OTP đã được gửi đến email của bạn')
  async sendRegisterOtp(@Body() dto: SendOtpDto) {
    return this.authService.sendRegisterOtp(dto);
  }

  @Public()
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @Post('register')
  @ResponseMessage('Đăng ký tài khoản thành công')
  async register(@Body() dto: RegisterDto, @Req() req: Request) {
    return this.authService.register(dto, extractRequestSessionMeta(req));
  }

  @Public()
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @Post('login')
  @ResponseMessage('Đăng nhập thành công')
  async login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.authService.login(dto, extractRequestSessionMeta(req));
  }

  @Public()
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @Post('forgot-password/send-otp')
  @ResponseMessage('Mã xác thực đặt lại mật khẩu đã được gửi đến email của bạn')
  async sendForgotPasswordOtp(@Body() dto: SendOtpDto) {
    return this.authService.sendForgotPasswordOtp(dto);
  }

  @Public()
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @Post('forgot-password/verify-otp')
  @ResponseMessage('Xác thực mã OTP thành công')
  async verifyForgotPasswordOtp(@Body() dto: VerifyForgotPasswordOtpDto) {
    return this.authService.verifyForgotPasswordOtp(dto);
  }

  @Public()
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @Post('forgot-password/reset')
  @ResponseMessage('Đặt lại mật khẩu thành công')
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Public()
  @Post('refresh')
  @ResponseMessage('Làm mới phiên đăng nhập thành công')
  async refresh(@Body() dto: RefreshTokenDto, @Req() req: Request) {
    return this.authService.refreshTokens(dto, extractRequestSessionMeta(req));
  }

  @Post('logout')
  @ResponseMessage('Đăng xuất thành công')
  async logout(@CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    const authHeader = req.headers.authorization;
    const accessToken = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7)
      : undefined;
    return this.authService.logout(user.id, accessToken, user.sessionId);
  }

  @Get('me')
  @ResponseMessage('Lấy thông tin tài khoản thành công')
  async getMe(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getProfile(user.id);
  }

  @Patch('me')
  @ResponseMessage('Cập nhật thông tin cá nhân thành công')
  async updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.authService.updateProfile(user.id, dto);
  }

  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @Patch('change-password')
  @ResponseMessage('Đổi mật khẩu thành công')
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(user, dto);
  }

  @Get('sessions')
  @ResponseMessage('Lấy danh sách phiên đăng nhập thành công')
  async getSessions(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getSessions(user.id, user.sessionId);
  }

  @Delete('sessions')
  @ResponseMessage('Đã đăng xuất khỏi tất cả các thiết bị khác')
  async revokeOtherSessions(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.revokeOtherSessions(user);
  }

  @Delete('sessions/:sessionId')
  @ResponseMessage('Đã thu hồi phiên đăng nhập thành công')
  async revokeSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('sessionId') sessionId: string,
  ) {
    return this.authService.revokeSession(user, sessionId);
  }
}
