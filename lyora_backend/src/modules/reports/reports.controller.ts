import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import {
  AccountAppealCredentialsDto,
  CreateAccountAppealDto,
} from './dto/account-appeal.dto';
import { CreateReportDto } from './dto/create-report.dto';
import { AccountAppealsService } from './services/account-appeals.service';
import { ReportsService } from './services/reports.service';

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
