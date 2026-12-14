import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums/role.enum';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { AdminAiService } from './admin-ai.service';
import { AdminAiAnalyticsQueryDto } from './dto/admin-ai-analytics-query.dto';
import { AdminAiLogsQueryDto } from './dto/admin-ai-logs-query.dto';
import { AdminAiReportExportQueryDto } from './dto/admin-ai-report-export-query.dto';
import { UpdateAiSettingsDto } from './dto/update-ai-settings.dto';

@Controller('admin/ai')
@UseGuards(RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminAiController {
  constructor(private readonly adminAiService: AdminAiService) {}

  @Get('overview')
  @ResponseMessage('Lấy tổng quan tính năng AI thành công')
  async getOverview(@Query() query: AdminAiAnalyticsQueryDto) {
    return this.adminAiService.getOverview(query);
  }

  @Get('analytics')
  @ResponseMessage('Lấy dữ liệu phân tích AI thành công')
  async getAnalytics(@Query() query: AdminAiAnalyticsQueryDto) {
    return this.adminAiService.getAnalytics(query);
  }

  @Get('settings')
  @ResponseMessage('Lấy cấu hình tính năng AI thành công')
  async getSettings() {
    return this.adminAiService.getSettings();
  }

  @Patch('settings')
  @ResponseMessage('Đã cập nhật cấu hình tính năng AI')
  async updateSettings(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Body() dto: UpdateAiSettingsDto,
  ) {
    return this.adminAiService.updateSettings(dto, adminUser);
  }

  @Post('health-check')
  @Throttle({ default: { limit: 6, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã hoàn tất kiểm tra kết nối AI')
  async runHealthCheck(@CurrentUser() adminUser: AuthenticatedUser) {
    return this.adminAiService.runHealthCheck(adminUser);
  }

  @Post('tagging/run-now')
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã thực thi lượt gắn chủ đề bài viết bằng AI')
  async runTaggingNow(@CurrentUser() adminUser: AuthenticatedUser) {
    return this.adminAiService.runTaggingNow(adminUser);
  }

  @Post('tagging/retry-failed')
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã đưa các bài gắn chủ đề lỗi về hàng đợi xử lý lại')
  async retryFailedTagging() {
    return this.adminAiService.retryFailedTagging();
  }

  @Get('logs')
  @ResponseMessage('Lấy nhật ký vận hành AI thành công')
  async getLogs(@Query() query: AdminAiLogsQueryDto) {
    return this.adminAiService.getLogs(query);
  }

  @Get('reports/summary')
  @ResponseMessage('Lấy báo cáo tổng hợp AI thành công')
  async getReportSummary(@Query() query: AdminAiAnalyticsQueryDto) {
    return this.adminAiService.getReportSummary(query);
  }

  @Get('reports/export')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ResponseMessage('Đã tạo tệp báo cáo AI định dạng CSV')
  async exportReport(@Query() query: AdminAiReportExportQueryDto) {
    return this.adminAiService.exportReportCsv(query);
  }
}
