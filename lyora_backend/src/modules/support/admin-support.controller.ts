import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums/role.enum';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { VietnameseParseUUIDPipe } from '../../common/pipes/vietnamese-parse-uuid.pipe';
import {
  isAllowedProfileImageMime,
  MAX_PROFILE_IMAGE_SIZE,
  ProfileMediaService,
} from '../users/services/profile-media.service';
import { AddSupportMemberDto } from './dto/add-support-member.dto';
import { CreateAdminDirectConversationDto } from './dto/create-admin-direct-conversation.dto';
import { CreateAdminGroupConversationDto } from './dto/create-admin-group-conversation.dto';
import { SearchAdminsQueryDto } from './dto/search-admins-query.dto';
import { SupportConversationsQueryDto } from './dto/support-conversations-query.dto';
import { SupportRequestsQueryDto } from './dto/support-requests-query.dto';
import { TransferAdminGroupOwnerDto } from './dto/transfer-admin-group-owner.dto';
import { UpdateAdminGroupSubjectDto } from './dto/update-admin-group-subject.dto';
import { UpdateSupportRequestStatusDto } from './dto/update-support-request-status.dto';
import { SupportService } from './support.service';

@Controller('admin/support')
@UseGuards(RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminSupportController {
  constructor(
    private readonly supportService: SupportService,
    private readonly profileMediaService: ProfileMediaService,
  ) {}

  @Get('requests/pending-count')
  @ResponseMessage('Lấy thống kê yêu cầu hỗ trợ thành công')
  async getPendingCount(@CurrentUser() adminUser: AuthenticatedUser) {
    return this.supportService.getAdminPendingCount(adminUser);
  }

  @Get('requests')
  @ResponseMessage('Lấy danh sách yêu cầu hỗ trợ quản trị thành công')
  async findAdminRequests(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Query() query: SupportRequestsQueryDto,
  ) {
    return this.supportService.findAdminRequests(adminUser, query);
  }

  @Get('requests/:id')
  @ResponseMessage('Lấy chi tiết yêu cầu hỗ trợ thành công')
  async findAdminRequestDetail(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
  ) {
    return this.supportService.findAdminRequestDetail(adminUser, id);
  }

  @Post('requests/:id/accept')
  @ResponseMessage('Tiếp nhận yêu cầu hỗ trợ thành công')
  async acceptSupportRequest(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
  ) {
    return this.supportService.acceptSupportRequest(adminUser, id);
  }

  @Patch('requests/:id/status')
  @ResponseMessage('Cập nhật trạng thái yêu cầu hỗ trợ thành công')
  async updateSupportRequestStatus(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: UpdateSupportRequestStatusDto,
  ) {
    return this.supportService.updateSupportRequestStatus(adminUser, id, dto);
  }

  @Get('admins')
  @ResponseMessage('Tìm kiếm quản trị viên thành công')
  async searchAdmins(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Query() query: SearchAdminsQueryDto,
  ) {
    return this.supportService.searchAdmins(adminUser, query);
  }

  @Get('conversations')
  @ResponseMessage('Lấy danh sách hội thoại hỗ trợ quản trị thành công')
  async findAdminConversations(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Query() query: SupportConversationsQueryDto,
  ) {
    return this.supportService.findAdminConversations(adminUser, query);
  }

  @Get('conversations/admin-direct/:targetAdminId')
  @ResponseMessage('Kiểm tra hội thoại nội bộ quản trị thành công')
  async findAdminDirectConversationByTarget(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('targetAdminId', VietnameseParseUUIDPipe) targetAdminId: string,
  ) {
    return this.supportService.findAdminDirectConversationByTarget(
      adminUser,
      targetAdminId,
    );
  }

  @Post('conversations/admin-direct')
  @ResponseMessage('Khởi tạo hội thoại nội bộ quản trị thành công')
  async createOrGetAdminDirectConversation(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Body() dto: CreateAdminDirectConversationDto,
  ) {
    return this.supportService.createOrGetAdminDirectConversation(
      adminUser,
      dto,
    );
  }

  @Post('conversations/group-avatar')
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Tải ảnh đại diện nhóm quản trị lên thành công')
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
  async uploadAdminGroupAvatar(@UploadedFile() file: Express.Multer.File) {
    return this.profileMediaService.uploadProfileImage(file);
  }

  @Post('conversations/admin-group')
  @ResponseMessage('Tạo nhóm hội thoại quản trị thành công')
  async createAdminGroupConversation(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Body() dto: CreateAdminGroupConversationDto,
  ) {
    return this.supportService.createAdminGroupConversation(adminUser, dto);
  }

  @Get('conversations/:id')
  @ResponseMessage('Lấy chi tiết hội thoại hỗ trợ thành công')
  async findAdminConversationDetail(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
  ) {
    return this.supportService.findAdminConversationDetail(adminUser, id);
  }

  @Patch('conversations/:id/subject')
  @ResponseMessage('Cập nhật thông tin nhóm quản trị thành công')
  async updateAdminGroupSubject(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: UpdateAdminGroupSubjectDto,
  ) {
    return this.supportService.updateAdminGroupSubject(adminUser, id, dto);
  }

  @Post('conversations/:id/transfer-owner')
  @ResponseMessage('Trao quyền trưởng nhóm quản trị thành công')
  async transferAdminGroupOwnership(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: TransferAdminGroupOwnerDto,
  ) {
    return this.supportService.transferAdminGroupOwnership(adminUser, id, dto);
  }

  @Post('conversations/:id/leave')
  @ResponseMessage('Rời khỏi nhóm quản trị thành công')
  async leaveAdminGroupConversation(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
  ) {
    return this.supportService.leaveAdminGroupConversation(adminUser, id);
  }

  @Delete('conversations/:id')
  @ResponseMessage('Xóa nhóm quản trị thành công')
  async dissolveAdminGroupConversation(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
  ) {
    return this.supportService.dissolveAdminGroupConversation(adminUser, id);
  }

  @Get('conversations/:id/members')
  @ResponseMessage('Lấy danh sách thành viên hội thoại hỗ trợ thành công')
  async getConversationMembers(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
  ) {
    return this.supportService.getConversationMembers(adminUser, id);
  }

  @Post('conversations/:id/members')
  @ResponseMessage('Thêm quản trị viên hỗ trợ thành công')
  async addAdminCollaborator(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: AddSupportMemberDto,
  ) {
    return this.supportService.addAdminCollaborator(adminUser, id, dto);
  }

  @Delete('conversations/:id/members/:adminId')
  @ResponseMessage('Xóa quản trị viên khỏi hội thoại thành công')
  async removeAdminCollaborator(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Param('adminId', VietnameseParseUUIDPipe) adminId: string,
  ) {
    return this.supportService.removeAdminCollaborator(adminUser, id, adminId);
  }

  @Post('outreach/post-appeals/:appealId')
  @ResponseMessage('Khởi tạo hội thoại trao đổi khiếu nại thành công')
  async initiatePostAppealOutreach(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('appealId', VietnameseParseUUIDPipe) appealId: string,
  ) {
    return this.supportService.initiatePostAppealOutreach(adminUser, appealId);
  }
}
