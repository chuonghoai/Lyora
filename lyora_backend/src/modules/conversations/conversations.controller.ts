import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums/role.enum';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { VietnameseParseUUIDPipe } from '../../common/pipes/vietnamese-parse-uuid.pipe';
import { LimitedUploadInterceptor } from '../system-settings/interceptors/limited-upload.interceptor';
import {
  isAllowedProfileImageMime,
  ProfileMediaService,
} from '../users/services/profile-media.service';
import { ConversationsService } from './conversations.service';
import { AddGroupMembersDto } from './dto/add-group-members.dto';
import { ConversationQueryDto } from './dto/conversation-query.dto';
import {
  ConversationDetailDto,
  ConversationSummaryDto,
  PaginatedConversationsDto,
} from './dto/conversation-response.dto';
import { CreateDirectConversationDto } from './dto/create-direct-conversation.dto';
import { CreateGroupConversationDto } from './dto/create-group-conversation.dto';
import { LeaveGroupDto } from './dto/leave-group.dto';
import { TransferGroupOwnershipDto } from './dto/transfer-group-ownership.dto';
import { UpdateGroupTitleDto } from './dto/update-group-title.dto';

@Controller('conversations')
export class ConversationsController {
  constructor(
    private readonly conversationsService: ConversationsService,
    private readonly profileMediaService: ProfileMediaService,
  ) {}

  @Get()
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Lấy danh sách cuộc hội thoại thành công')
  async findAll(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Query() query: ConversationQueryDto,
  ): Promise<PaginatedConversationsDto> {
    return this.conversationsService.findAllPaginated(currentUser.id, query);
  }

  @Get('invitations/pending')
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Lấy danh sách lời mời nhóm chờ xác nhận thành công')
  async getPendingBlockedInvitations(
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.conversationsService.getPendingBlockedInvitations(
      currentUser.id,
    );
  }

  @Post('invitations/:requestId/consent')
  @Roles(UserRole.CLIENT)
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã phản hồi lời mời tham gia nhóm')
  async respondBlockedInvitationConsent(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('requestId', VietnameseParseUUIDPipe) requestId: string,
    @Body() body: { accept: boolean },
  ) {
    return this.conversationsService.respondBlockedInvitationConsent(
      currentUser.id,
      requestId,
      Boolean(body?.accept),
    );
  }

  @Get(':id')
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Lấy thông tin chi tiết cuộc hội thoại thành công')
  async findOne(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
  ): Promise<ConversationDetailDto> {
    return this.conversationsService.findById(currentUser.id, id);
  }

  @Post('direct')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Khởi tạo cuộc hội thoại trực tiếp thành công')
  async createDirect(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body() dto: CreateDirectConversationDto,
  ): Promise<ConversationSummaryDto> {
    return this.conversationsService.createDirectConversation(
      currentUser.id,
      dto,
    );
  }

  @Post('group')
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Khởi tạo cuộc hội thoại nhóm thành công')
  async createGroup(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body() dto: CreateGroupConversationDto,
    @Headers('x-idempotency-key') headerIdempotencyKey?: string,
  ): Promise<ConversationDetailDto> {
    const effectiveKey = headerIdempotencyKey || dto.idempotencyKey;
    return this.conversationsService.createGroupConversation(
      currentUser.id,
      dto,
      effectiveKey,
    );
  }

  @Post('group-avatar')
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Tải ảnh đại diện nhóm lên thành công')
  @UseInterceptors(
    LimitedUploadInterceptor({
      field: 'file',
      sizeLimitKey: 'profileImageMaxSizeMb',
      fileFilter: (_req, file, callback) => {
        if (!isAllowedProfileImageMime(file.mimetype)) {
          callback(
            new BadRequestException(
              'Chỉ hỗ trợ tệp ảnh định dạng JPG, PNG, WEBP hoặc GIF',
            ),
            false,
          );
          return;
        }
        callback(null, true);
      },
    }),
  )
  async uploadGroupAvatar(@UploadedFile() file: Express.Multer.File) {
    return this.profileMediaService.uploadProfileImage(file);
  }

  @Patch(':id/title')
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Cập nhật thông tin nhóm thành công')
  async updateGroupTitle(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: UpdateGroupTitleDto,
  ): Promise<ConversationDetailDto> {
    return this.conversationsService.updateGroupTitle(currentUser.id, id, dto);
  }

  @Get(':id/members')
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Lấy danh sách thành viên nhóm thành công')
  async getGroupMembers(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
  ) {
    return this.conversationsService.getGroupMembersPaginated(
      currentUser.id,
      id,
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
      search,
    );
  }

  @Patch(':id/ai-summary')
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Cập nhật cài đặt AI tóm tắt tin nhắn thành công')
  async updateAiSummarySetting(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() body: { enabled: boolean },
  ) {
    return this.conversationsService.updateAiSummarySetting(
      currentUser.id,
      id,
      Boolean(body?.enabled),
    );
  }

  @Post(':id/ai-summary/respond')
  @Roles(UserRole.CLIENT)
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã phản hồi yêu cầu AI tóm tắt tin nhắn')
  async respondAiSummaryRequest(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() body: { accept: boolean },
  ) {
    return this.conversationsService.respondAiSummaryRequest(
      currentUser.id,
      id,
      Boolean(body?.accept),
    );
  }

  @Delete(':id/ai-summary/pending')
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Đã hủy yêu cầu AI tóm tắt tin nhắn')
  async cancelAiSummaryRequest(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
  ) {
    return this.conversationsService.cancelAiSummaryRequest(currentUser.id, id);
  }

  @Patch(':id/settings')
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Cập nhật cài đặt nhóm trò chuyện thành công')
  async updateGroupSettings(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() body: { requireJoinApproval: boolean },
  ) {
    return this.conversationsService.updateGroupSettings(
      currentUser.id,
      id,
      Boolean(body?.requireJoinApproval),
    );
  }

  @Get(':id/bans')
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Lấy danh sách cấm vĩnh viễn thành công')
  async getGroupBans(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
  ) {
    return this.conversationsService.getGroupBans(currentUser.id, id);
  }

  @Post(':id/bans')
  @Roles(UserRole.CLIENT)
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã mời thành viên ra khỏi nhóm và cấm vĩnh viễn')
  async banGroupMember(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() body: { userId: string; reason?: string },
  ) {
    if (!body?.userId) {
      throw new BadRequestException('Thiếu mã người dùng cần cấm');
    }
    return this.conversationsService.banGroupMember(
      currentUser.id,
      id,
      body.userId,
      body.reason,
    );
  }

  @Delete(':id/bans/:userId')
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Đã gỡ cấm thành viên khỏi nhóm')
  async unbanGroupMember(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Param('userId', VietnameseParseUUIDPipe) userId: string,
  ) {
    return this.conversationsService.unbanGroupMember(
      currentUser.id,
      id,
      userId,
    );
  }

  @Get(':id/join-requests')
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Lấy danh sách yêu cầu vào nhóm thành công')
  async getJoinRequests(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
  ) {
    return this.conversationsService.getJoinRequests(currentUser.id, id);
  }

  @Post(':id/join-requests/:requestId/approve')
  @Roles(UserRole.CLIENT)
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã phê duyệt yêu cầu vào nhóm')
  async approveJoinRequest(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Param('requestId', VietnameseParseUUIDPipe) requestId: string,
  ) {
    return this.conversationsService.approveJoinRequest(
      currentUser.id,
      id,
      requestId,
    );
  }

  @Post(':id/join-requests/:requestId/reject')
  @Roles(UserRole.CLIENT)
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã từ chối yêu cầu vào nhóm')
  async rejectJoinRequest(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Param('requestId', VietnameseParseUUIDPipe) requestId: string,
  ) {
    return this.conversationsService.rejectJoinRequest(
      currentUser.id,
      id,
      requestId,
    );
  }

  @Post(':id/members')
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Thêm thành viên vào nhóm thành công')
  async addMembers(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: AddGroupMembersDto,
  ): Promise<ConversationDetailDto> {
    return this.conversationsService.addGroupMembers(currentUser.id, id, dto);
  }

  @Delete(':id/members/:userId')
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Xóa thành viên khỏi nhóm thành công')
  async removeMember(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Param('userId', VietnameseParseUUIDPipe) userId: string,
  ): Promise<ConversationDetailDto> {
    return this.conversationsService.removeMember(currentUser.id, id, userId);
  }

  @Post(':id/transfer-owner')
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Chuyển quyền Trưởng nhóm thành công')
  async transferOwnership(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: TransferGroupOwnershipDto,
  ): Promise<ConversationDetailDto> {
    return this.conversationsService.transferOwnership(currentUser.id, id, dto);
  }

  @Post(':id/leave')
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Rời khỏi nhóm thành công')
  async leaveGroup(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: LeaveGroupDto,
  ): Promise<{ success: boolean; message: string }> {
    return this.conversationsService.leaveGroup(currentUser.id, id, dto);
  }

  @Delete(':id')
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Giải tán nhóm thành công')
  async dissolveGroup(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
  ): Promise<{ success: boolean; message: string }> {
    return this.conversationsService.dissolveGroup(currentUser.id, id);
  }
}
