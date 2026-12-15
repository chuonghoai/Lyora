import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums/role.enum';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PlatformActivityQueryDto } from './dto/platform-activity-query.dto';
import { PlatformActivityService } from './platform-activity.service';

@Controller('admin/system/platform-activity')
@UseGuards(RolesGuard)
@Roles(UserRole.ADMIN)
export class PlatformActivityController {
  constructor(
    private readonly platformActivityService: PlatformActivityService,
  ) {}

  @Get()
  @ResponseMessage('Lấy thống kê hoạt động nền tảng thành công')
  async getPlatformActivity(@Query() query: PlatformActivityQueryDto) {
    return this.platformActivityService.getPlatformActivity(query.date);
  }
}
