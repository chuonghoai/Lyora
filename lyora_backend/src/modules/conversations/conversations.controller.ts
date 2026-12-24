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
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums/role.enum';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { VietnameseParseUUIDPipe } from '../../common/pipes/vietnamese-parse-uuid.pipe';
import {
  isAllowedProfileImageMime,
  MAX_PROFILE_IMAGE_SIZE,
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
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_PROFILE_IMAGE_SIZE, files: 1 },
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
