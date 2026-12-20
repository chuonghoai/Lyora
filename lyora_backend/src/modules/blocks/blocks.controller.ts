import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ApiResponseDto } from '../../common/dto/api-response.dto';
import { UserRole } from '../../common/enums/role.enum';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { VietnameseParseUUIDPipe } from '../../common/pipes/vietnamese-parse-uuid.pipe';
import { UserBlocksService } from './blocks.service';
import {
  BlockActionResponseDto,
  BlockStatusResponseDto,
  UnblockActionResponseDto,
} from './dto/block-response.dto';
import { BlockedUsersQueryDto } from './dto/blocked-users-query.dto';

@Controller('blocks')
@Roles(UserRole.CLIENT)
export class BlocksController {
  constructor(private readonly userBlocksService: UserBlocksService) {}

  @Get()
  @ResponseMessage('Lấy danh sách người dùng đã chặn thành công')
  async getBlockedUsers(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Query() query: BlockedUsersQueryDto,
  ) {
    const result = await this.userBlocksService.getBlockedUsers(
      currentUser.id,
      query,
    );
    return new ApiResponseDto(
      true,
      'Lấy danh sách người dùng đã chặn thành công',
      result,
    );
  }

  @Get('status/:userId')
  @ResponseMessage('Lấy trạng thái chặn thành công')
  async getBlockStatus(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('userId', VietnameseParseUUIDPipe) userId: string,
  ): Promise<BlockStatusResponseDto> {
    return this.userBlocksService.getBlockStatus(currentUser.id, userId);
  }

  @Post(':userId')
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Đã chặn người dùng thành công')
  async blockUser(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('userId', VietnameseParseUUIDPipe) userId: string,
  ): Promise<BlockActionResponseDto> {
    return this.userBlocksService.blockUser(currentUser.id, userId);
  }

  @Delete(':userId')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã bỏ chặn người dùng thành công')
  async unblockUser(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('userId', VietnameseParseUUIDPipe) userId: string,
  ): Promise<UnblockActionResponseDto> {
    return this.userBlocksService.unblockUser(currentUser.id, userId);
  }
}
