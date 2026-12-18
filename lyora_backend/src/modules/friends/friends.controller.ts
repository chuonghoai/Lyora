import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { OptionalAuth } from '../../common/decorators/optional-auth.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ApiResponseDto } from '../../common/dto/api-response.dto';
import { UserRole } from '../../common/enums/role.enum';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { VietnameseParseUUIDPipe } from '../../common/pipes/vietnamese-parse-uuid.pipe';
import { AcceptedFriendsQueryDto } from './dto/accepted-friends-query.dto';
import { FriendResponseDto } from './dto/friend-response.dto';
import { FriendDiscoveryResponseDto } from './dto/friend-discovery-response.dto';
import { FriendSearchQueryDto } from './dto/friend-search-query.dto';
import { MentionSuggestionsQueryDto } from './dto/mention-suggestions-query.dto';
import { FriendsService } from './friends.service';

@Controller('friends')
export class FriendsController {
  constructor(private readonly friendsService: FriendsService) {}

  @Get()
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Lấy danh sách bạn bè thành công')
  async getFriends(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Query('excludeBlocked') excludeBlocked?: string,
  ): Promise<FriendResponseDto[]> {
    return this.friendsService.getAcceptedFriends(
      currentUser.id,
      excludeBlocked === 'true',
    );
  }

  @Get('paginated')
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Lấy danh sách bạn bè phân trang thành công')
  async getFriendsPaginated(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Query() query: AcceptedFriendsQueryDto,
  ) {
    const result = await this.friendsService.getAcceptedFriendsPaginated(
      currentUser.id,
      query,
    );
    return new ApiResponseDto(
      true,
      'Lấy danh sách bạn bè phân trang thành công',
      result,
    );
  }

  @Get('suggestions')
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Lấy gợi ý kết bạn thành công')
  async getSuggestions(
    @CurrentUser() currentUser: AuthenticatedUser,
  ): Promise<FriendDiscoveryResponseDto[]> {
    return this.friendsService.getSuggestions(currentUser.id);
  }

  @Get('search')
  @OptionalAuth()
  @ResponseMessage('Tìm kiếm thành viên thành công')
  async searchMembers(
    @CurrentUser() currentUser: AuthenticatedUser | undefined,
    @Query() query: FriendSearchQueryDto,
  ): Promise<{ items: FriendDiscoveryResponseDto[]; totalItems: number }> {
    return this.friendsService.searchMembers(currentUser?.id, query);
  }

  @Get('mention-suggestions')
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Lấy gợi ý nhắc đến thành viên thành công')
  async getMentionSuggestions(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Query() query: MentionSuggestionsQueryDto,
  ) {
    return this.friendsService.getMentionSuggestions(currentUser.id, query);
  }

  @Get('requests/received')
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Lấy lời mời kết bạn thành công')
  async getReceivedRequests(
    @CurrentUser() currentUser: AuthenticatedUser,
  ): Promise<FriendDiscoveryResponseDto[]> {
    return this.friendsService.getReceivedRequests(currentUser.id);
  }

  @Post(':userId/requests')
  @Roles(UserRole.CLIENT)
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Đã gửi lời mời kết bạn')
  async sendRequest(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('userId', VietnameseParseUUIDPipe) userId: string,
  ): Promise<void> {
    await this.friendsService.sendRequest(currentUser.id, userId);
  }

  @Patch(':userId/requests/accept')
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Đã chấp nhận lời mời kết bạn')
  async acceptRequest(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('userId', VietnameseParseUUIDPipe) userId: string,
  ): Promise<void> {
    await this.friendsService.acceptRequest(currentUser.id, userId);
  }

  @Delete(':userId/requests')
  @Roles(UserRole.CLIENT)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ResponseMessage('Đã hủy lời mời kết bạn')
  async removeRequest(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('userId', VietnameseParseUUIDPipe) userId: string,
  ): Promise<void> {
    await this.friendsService.removeRequest(currentUser.id, userId);
  }

  @Delete(':userId')
  @Roles(UserRole.CLIENT)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ResponseMessage('Đã hủy kết bạn')
  async unfriend(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('userId', VietnameseParseUUIDPipe) userId: string,
  ): Promise<void> {
    await this.friendsService.unfriend(currentUser.id, userId);
  }
}
