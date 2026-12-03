import { Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums/role.enum';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { VietnameseParseUUIDPipe } from '../../common/pipes/vietnamese-parse-uuid.pipe';
import { NotificationsQueryDto } from './dto/notifications-query.dto';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @Roles(UserRole.CLIENT, UserRole.ADMIN)
  @ResponseMessage('Lấy thông báo thành công')
  findMine(@CurrentUser() user: AuthenticatedUser) {
    return this.notificationsService.findMine(user.id);
  }

  @Get('all')
  @Roles(UserRole.CLIENT, UserRole.ADMIN)
  @ResponseMessage('Lấy danh sách thông báo thành công')
  findMinePaginated(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: NotificationsQueryDto,
  ) {
    return this.notificationsService.findMinePaginated(user.id, query);
  }

  @Patch('read-all')
  @Roles(UserRole.CLIENT, UserRole.ADMIN)
  @ResponseMessage('Đã đánh dấu toàn bộ thông báo là đã đọc')
  markAllRead(@CurrentUser() user: AuthenticatedUser) {
    return this.notificationsService.markAllRead(user.id);
  }

  @Patch(':id/read')
  @Roles(UserRole.CLIENT, UserRole.ADMIN)
  @ResponseMessage('Đã đánh dấu thông báo là đã đọc')
  markRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
  ) {
    return this.notificationsService.markRead(user.id, id);
  }
}
