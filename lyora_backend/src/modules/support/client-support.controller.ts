import {
  Body,
  Controller,
  Get,
  Param,
  Post,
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
import { CreateSupportRequestDto } from './dto/create-support-request.dto';
import { SupportConversationsQueryDto } from './dto/support-conversations-query.dto';
import { SupportRequestsQueryDto } from './dto/support-requests-query.dto';
import { SupportService } from './support.service';

@Controller('support')
@UseGuards(RolesGuard)
@Roles(UserRole.CLIENT)
export class ClientSupportController {
  constructor(private readonly supportService: SupportService) {}

  @Post('requests')
  @ResponseMessage('Gửi yêu cầu hỗ trợ thành công')
  async createSupportRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateSupportRequestDto,
  ) {
    return this.supportService.createSupportRequest(user, dto);
  }

  @Get('requests')
  @ResponseMessage('Lấy danh sách yêu cầu hỗ trợ thành công')
  async findClientRequests(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: SupportRequestsQueryDto,
  ) {
    return this.supportService.findClientRequests(user, query);
  }

  @Get('requests/:id')
  @ResponseMessage('Lấy chi tiết yêu cầu hỗ trợ thành công')
  async findClientRequestDetail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
  ) {
    return this.supportService.findClientRequestDetail(user, id);
  }

  @Get('conversations')
  @ResponseMessage('Lấy danh sách hội thoại hỗ trợ thành công')
  async findClientConversations(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: SupportConversationsQueryDto,
  ) {
    return this.supportService.findClientConversations(user, query);
  }

  @Get('conversations/:id')
  @ResponseMessage('Lấy chi tiết hội thoại hỗ trợ thành công')
  async findClientConversationDetail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
  ) {
    return this.supportService.findClientConversationDetail(user, id);
  }
}
