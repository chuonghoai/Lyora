import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums/role.enum';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { VietnameseParseUUIDPipe } from '../../common/pipes/vietnamese-parse-uuid.pipe';
import {
  AdminAccountAppealsQueryDto,
  ApproveAccountAppealDto,
  RejectAccountAppealDto,
} from './dto/account-appeal.dto';
import {
  AdminReportCaseQueryDto,
  AdminReportsQueryDto,
  ResolveReportCaseDto,
} from './dto/admin-reports.dto';
import { AccountAppealsService } from './services/account-appeals.service';
import { ReportsService } from './services/reports.service';

@Controller('admin/reports')
@UseGuards(RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('statistics')
  @ResponseMessage('Lấy thống kê báo cáo vi phạm thành công')
  async getStatistics() {
    return this.reportsService.getStatistics();
  }

  @Get('pending-count')
  @ResponseMessage('Lấy số việc chờ xử lý thành công')
  async getPendingCount() {
    return this.reportsService.getPendingCount();
  }

  @Get()
  @ResponseMessage('Lấy danh sách báo cáo vi phạm thành công')
  async getCases(@Query() query: AdminReportsQueryDto) {
    return this.reportsService.getCases(query);
  }

  @Get('case')
  @ResponseMessage('Lấy chi tiết báo cáo vi phạm thành công')
  async getCase(@Query() query: AdminReportCaseQueryDto) {
    return this.reportsService.getCaseDetail(query);
  }

  @Patch('case/resolve')
  @ResponseMessage('Đã xử lý báo cáo vi phạm')
  async resolveCase(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Body() dto: ResolveReportCaseDto,
  ) {
    return this.reportsService.resolveCase(adminUser, dto);
  }
}

@Controller('admin/account-appeals')
@UseGuards(RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminAccountAppealsController {
  constructor(private readonly accountAppealsService: AccountAppealsService) {}

  @Get()
  @ResponseMessage('Lấy danh sách khiếu nại tài khoản thành công')
  async list(@Query() query: AdminAccountAppealsQueryDto) {
    return this.accountAppealsService.list(query);
  }

  @Patch(':id/approve')
  @ResponseMessage('Đã chấp nhận khiếu nại và mở khóa tài khoản')
  async approve(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: ApproveAccountAppealDto,
  ) {
    return this.accountAppealsService.approve(adminUser, id, dto);
  }

  @Patch(':id/reject')
  @ResponseMessage('Đã từ chối khiếu nại tài khoản')
  async reject(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: RejectAccountAppealDto,
  ) {
    return this.accountAppealsService.reject(adminUser, id, dto);
  }
}
