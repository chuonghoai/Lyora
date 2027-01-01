import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { OptionalAuth } from '../../common/decorators/optional-auth.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums/role.enum';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { VietnameseParseUUIDPipe } from '../../common/pipes/vietnamese-parse-uuid.pipe';
import { FollowsService, type FollowStatusResponse } from './follows.service';

@Controller('follows')
export class FollowsController {
  constructor(private readonly followsService: FollowsService) {}

  @Get('status/:userId')
  @OptionalAuth()
  @ResponseMessage('Lấy trạng thái theo dõi thành công')
  async getStatus(
    @CurrentUser() currentUser: AuthenticatedUser | undefined,
    @Param('userId', VietnameseParseUUIDPipe) userId: string,
  ): Promise<FollowStatusResponse> {
    return this.followsService.getFollowStatus(currentUser?.id, userId);
  }

  @Post(':userId')
  @Roles(UserRole.CLIENT)
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã theo dõi người dùng')
  async follow(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('userId', VietnameseParseUUIDPipe) userId: string,
  ): Promise<FollowStatusResponse> {
    return this.followsService.followUser(currentUser.id, userId);
  }

  @Delete(':userId')
  @Roles(UserRole.CLIENT)
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã bỏ theo dõi người dùng')
  async unfollow(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('userId', VietnameseParseUUIDPipe) userId: string,
  ): Promise<FollowStatusResponse> {
    return this.followsService.unfollowUser(currentUser.id, userId);
  }
}
