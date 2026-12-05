import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ApiResponseDto } from '../../common/dto/api-response.dto';
import { UserRole } from '../../common/enums/role.enum';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { AiChatService } from './ai-chat.service';
import { GetAiMediaQueryDto } from './dto/get-ai-media-query.dto';
import { GetAiMessagesQueryDto } from './dto/get-ai-messages-query.dto';

@Controller('ai-chat')
@Roles(UserRole.CLIENT, UserRole.ADMIN)
export class AiChatController {
  constructor(private readonly aiChatService: AiChatService) {}

  @Get('conversation')
  @ResponseMessage('Lấy thông tin kênh trợ lý Lyora AI thành công')
  async getConversation(@CurrentUser() currentUser: AuthenticatedUser) {
    return this.aiChatService.getOrCreateConversation({
      id: currentUser.id,
      role: currentUser.role,
    });
  }

  @Get('messages')
  @ResponseMessage('Lấy lịch sử trò chuyện với Lyora AI thành công')
  async getMessages(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Query() query: GetAiMessagesQueryDto,
  ) {
    return this.aiChatService.getMessages(
      { id: currentUser.id, role: currentUser.role },
      query,
    );
  }

  @Get('media')
  @ResponseMessage('Lấy kho phương tiện và bài viết kênh Lyora AI thành công')
  async getMedia(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Query() query: GetAiMediaQueryDto,
  ) {
    const result = await this.aiChatService.getMedia(
      { id: currentUser.id, role: currentUser.role },
      query,
    );
    return new ApiResponseDto(
      true,
      'Lấy kho phương tiện và bài viết kênh Lyora AI thành công',
      result,
    );
  }

  @Post('read')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Cập nhật trạng thái đã đọc kênh Lyora AI thành công')
  async markRead(@CurrentUser() currentUser: AuthenticatedUser) {
    return this.aiChatService.markConversationRead({
      id: currentUser.id,
      role: currentUser.role,
    });
  }

  @Delete('messages')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã xóa lịch sử trò chuyện với Lyora AI')
  async clearHistory(@CurrentUser() currentUser: AuthenticatedUser) {
    return this.aiChatService.clearHistory({
      id: currentUser.id,
      role: currentUser.role,
    });
  }
}
