import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { VietnameseParseUUIDPipe } from '../../common/pipes/vietnamese-parse-uuid.pipe';
import {
  AccountAppealCredentialsDto,
  CreateAccountAppealDto,
} from './dto/account-appeal.dto';
import { CreateReportDto } from './dto/create-report.dto';
import { ViolationWarningsQueryDto } from './dto/violation-warnings.dto';
import { AccountAppealsService } from './services/account-appeals.service';
import { ReportsService } from './services/reports.service';
import { ViolationWarningsService } from './services/violation-warnings.service';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Đã gửi báo cáo, Quản trị viên sẽ xem xét sớm')
  async create(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body() dto: CreateReportDto,
  ) {
    return this.reportsService.createReport(currentUser, dto);
  }

  @Get('me')
  @ResponseMessage('Lấy danh sách báo cáo của bạn thành công')
  async getMine(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ) {
    return this.reportsService.getMyReports(currentUser, query);
  }
}

/** Khiếu nại tài khoản bị khóa: gọi từ màn hình đăng nhập nên không cần token. */
@Controller('account-appeals')
export class AccountAppealsController {
  constructor(private readonly accountAppealsService: AccountAppealsService) {}

  @Public()
  @Post()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Đã gửi khiếu nại, Quản trị viên sẽ phản hồi sớm')
  async submit(@Body() dto: CreateAccountAppealDto) {
    return this.accountAppealsService.submit(dto);
  }

  @Public()
  @Post('latest')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Lấy trạng thái khiếu nại thành công')
  async latest(@Body() dto: AccountAppealCredentialsDto) {
    return this.accountAppealsService.getLatest(dto);
  }
}

/** Cảnh cáo vi phạm mà người dùng đã nhận. Chỉ chính chủ xem được. */
@Controller('violation-warnings')
export class ViolationWarningsController {
  constructor(
    private readonly violationWarningsService: ViolationWarningsService,
  ) {}

  @Get()
  @ResponseMessage('Lấy danh sách cảnh cáo vi phạm thành công')
  async list(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Query() query: ViolationWarningsQueryDto,
  ) {
    return this.violationWarningsService.list(currentUser, query);
  }

  @Get('unread-count')
  @ResponseMessage('Lấy số cảnh cáo chưa đọc thành công')
  async unreadCount(@CurrentUser() currentUser: AuthenticatedUser) {
    return this.violationWarningsService.countUnread(currentUser);
  }

  @Patch('read-all')
  @ResponseMessage('Đã đánh dấu tất cả cảnh cáo là đã đọc')
  async markAllRead(@CurrentUser() currentUser: AuthenticatedUser) {
    return this.violationWarningsService.markAllRead(currentUser);
  }

  @Patch(':id/read')
  @ResponseMessage('Đã đánh dấu cảnh cáo là đã đọc')
  async markRead(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
  ) {
    return this.violationWarningsService.markRead(currentUser, id);
  }
}
