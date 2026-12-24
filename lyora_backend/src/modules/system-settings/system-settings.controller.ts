import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums/role.enum';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { UpdateContentLimitsDto } from './dto/update-content-limits.dto';
import { ContentLimitsService } from './services/content-limits.service';
import { SystemHealthService } from './services/system-health.service';

@Controller()
export class SystemSettingsController {
  constructor(
    private readonly contentLimitsService: ContentLimitsService,
    private readonly systemHealthService: SystemHealthService,
  ) {}

  @Get('system/content-limits')
  @ResponseMessage('Lấy giới hạn nội dung thành công')
  async getEffectiveLimits() {
    return this.contentLimitsService.getEffectiveLimits();
  }

  @Get('admin/system/content-limits')
  @Roles(UserRole.ADMIN)
  @ResponseMessage('Lấy cấu hình giới hạn nội dung thành công')
  async getContentLimitSettings() {
    return this.contentLimitsService.getSettings();
  }

  @Patch('admin/system/content-limits')
  @Roles(UserRole.SUPER_ADMIN)
  @ResponseMessage('Đã cập nhật giới hạn nội dung')
  async updateContentLimitSettings(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: UpdateContentLimitsDto,
  ) {
    return this.contentLimitsService.updateSettings(dto, admin.id);
  }

  @Get('admin/system/health')
  @Roles(UserRole.ADMIN)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ResponseMessage('Đã kiểm tra tình trạng hệ thống')
  async getHealth() {
    return this.systemHealthService.getReport();
  }

  @Post('admin/system/health/assess')
  @Roles(UserRole.ADMIN)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('AI đã đánh giá tình trạng hệ thống')
  async assessHealth(@CurrentUser() admin: AuthenticatedUser) {
    return this.systemHealthService.assess(admin);
  }
}
