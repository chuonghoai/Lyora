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
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { OptionalAuth } from '../../common/decorators/optional-auth.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { VietnameseParseUUIDPipe } from '../../common/pipes/vietnamese-parse-uuid.pipe';
import { CreateGroupDto } from './dto/create-group.dto';
import { GroupMemberQueryDto } from './dto/group-member-query.dto';
import { GroupMyPostsQueryDto } from './dto/group-my-posts-query.dto';
import { GroupQueryDto } from './dto/group-query.dto';
import { InviteGroupMembersDto } from './dto/invite-group-members.dto';
import { JoinGroupDto } from './dto/join-group.dto';
import {
  RejectGroupPostDto,
  RejectJoinRequestDto,
} from './dto/reject-group-action.dto';
import { RespondGroupInvitationDto } from './dto/respond-group-invitation.dto';
import { UpdateGroupMemberRoleDto } from './dto/update-group-member-role.dto';
import { UpdateGroupDto } from './dto/update-group.dto';
import { GroupsService } from './groups.service';

const MAX_GROUP_IMAGE_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

@Controller('groups')
export class GroupsController {
  constructor(private readonly groupsService: GroupsService) {}

  @Post('upload-image')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Tải ảnh hội nhóm lên thành công')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_GROUP_IMAGE_BYTES, files: 1 },
      fileFilter: (_req, file, callback) => {
        const mime = (file.mimetype || '').split(';')[0].trim().toLowerCase();
        if (!ALLOWED_IMAGE_MIMES.has(mime)) {
          callback(
            new BadRequestException(
              'Chỉ hỗ trợ tệp ảnh định dạng JPG, PNG hoặc WEBP',
            ),
            false,
          );
          return;
        }
        callback(null, true);
      },
    }),
  )
  async uploadImage(@UploadedFile() file: Express.Multer.File) {
    return this.groupsService.uploadGroupImage(file);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Tạo hội nhóm cộng đồng thành công')
  async create(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body() dto: CreateGroupDto,
  ) {
    return this.groupsService.create(currentUser, dto);
  }

  @Get()
  @OptionalAuth()
  @ResponseMessage('Lấy danh sách hội nhóm thành công')
  async findAll(
    @CurrentUser() currentUser: AuthenticatedUser | undefined,
    @Query() query: GroupQueryDto,
  ) {
    return this.groupsService.findAll(currentUser, query);
  }

  @Get(':id')
  @OptionalAuth()
  @ResponseMessage('Lấy thông tin chi tiết hội nhóm thành công')
  async findOne(
    @CurrentUser() currentUser: AuthenticatedUser | undefined,
    @Param('id', VietnameseParseUUIDPipe) id: string,
  ) {
    return this.groupsService.findOne(currentUser, id);
  }

  @Patch(':id')
  @ResponseMessage('Cập nhật thông tin hội nhóm thành công')
  async update(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: UpdateGroupDto,
  ) {
    return this.groupsService.update(currentUser, id, dto);
  }

  @Delete(':id')
  @ResponseMessage('Đã giải tán hội nhóm thành công')
  async remove(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
  ) {
    await this.groupsService.remove(currentUser, id);
    return null;
  }

  @Post(':id/join')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Gửi yêu cầu gia nhập hội nhóm thành công')
  async join(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: JoinGroupDto,
  ) {
    return this.groupsService.join(currentUser, id, dto);
  }

  @Delete(':id/join-request')
  @ResponseMessage('Đã hủy yêu cầu gia nhập hội nhóm')
  async cancelJoinRequest(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
  ) {
    await this.groupsService.cancelJoinRequest(currentUser, id);
    return null;
  }

  @Post(':id/leave')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã rời khỏi hội nhóm')
  async leave(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
  ) {
    await this.groupsService.leave(currentUser, id);
    return null;
  }

  @Get(':id/members')
  @OptionalAuth()
  @ResponseMessage('Lấy danh sách thành viên hội nhóm thành công')
  async getMembers(
    @CurrentUser() currentUser: AuthenticatedUser | undefined,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Query() query: GroupMemberQueryDto,
  ) {
    return this.groupsService.getMembers(currentUser, id, query);
  }

  @Get(':id/join-requests')
  @ResponseMessage('Lấy danh sách yêu cầu gia nhập thành công')
  async getJoinRequests(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Query() query: GroupMemberQueryDto,
  ) {
    return this.groupsService.getJoinRequests(currentUser, id, query);
  }

  @Post(':id/join-requests/approve-all')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã phê duyệt toàn bộ yêu cầu gia nhập nhóm')
  async approveAllJoinRequests(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
  ) {
    return this.groupsService.approveAllJoinRequests(currentUser, id);
  }

  @Post(':id/join-requests/reject-all')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã từ chối toàn bộ yêu cầu gia nhập nhóm')
  async rejectAllJoinRequests(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto?: RejectJoinRequestDto,
  ) {
    return this.groupsService.rejectAllJoinRequests(currentUser, id, dto);
  }

  @Post(':id/join-requests/:memberId/approve')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã phê duyệt thành viên gia nhập nhóm')
  async approveJoinRequest(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Param('memberId', VietnameseParseUUIDPipe) memberId: string,
  ) {
    return this.groupsService.approveJoinRequest(currentUser, id, memberId);
  }

  @Post(':id/join-requests/:memberId/reject')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã từ chối yêu cầu gia nhập nhóm')
  async rejectJoinRequest(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Param('memberId', VietnameseParseUUIDPipe) memberId: string,
    @Body() dto?: RejectJoinRequestDto,
  ) {
    await this.groupsService.rejectJoinRequest(currentUser, id, memberId, dto);
    return null;
  }

  @Patch(':id/members/:userId/role')
  @ResponseMessage('Cập nhật vai trò thành viên thành công')
  async updateMemberRole(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Param('userId', VietnameseParseUUIDPipe) userId: string,
    @Body() dto: UpdateGroupMemberRoleDto,
  ) {
    return this.groupsService.updateMemberRole(currentUser, id, userId, dto);
  }

  @Delete(':id/members/:userId')
  @ResponseMessage('Đã xóa thành viên khỏi hội nhóm')
  async removeMember(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Param('userId', VietnameseParseUUIDPipe) userId: string,
  ) {
    await this.groupsService.removeMember(currentUser, id, userId);
    return null;
  }

  @Post(':id/invitations')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã gửi lời mời tham gia hội nhóm')
  async inviteFriends(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: InviteGroupMembersDto,
  ) {
    return this.groupsService.inviteFriends(currentUser, id, dto);
  }

  @Post(':id/invitations/respond')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã phản hồi lời mời tham gia hội nhóm')
  async respondInvitation(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: RespondGroupInvitationDto,
  ) {
    return this.groupsService.respondInvitation(currentUser, id, dto);
  }

  @Get(':id/my-posts')
  @ResponseMessage('Lấy thông tin bài viết cá nhân trong nhóm thành công')
  async getMyPosts(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Query() query: GroupMyPostsQueryDto,
  ) {
    return this.groupsService.getMyPosts(currentUser, id, query);
  }

  @Get(':id/pending-posts')
  @ResponseMessage('Lấy danh sách bài viết chờ duyệt thành công')
  async getPendingPosts(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Query() query: GroupMemberQueryDto,
  ) {
    return this.groupsService.getPendingPosts(currentUser, id, query);
  }

  @Post(':id/pending-posts/approve-all')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã phê duyệt toàn bộ bài viết chờ duyệt')
  async approveAllPendingPosts(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
  ) {
    return this.groupsService.approveAllPendingPosts(currentUser, id);
  }

  @Post(':id/pending-posts/reject-all')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã từ chối toàn bộ bài viết chờ duyệt')
  async rejectAllPendingPosts(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: RejectGroupPostDto,
  ) {
    return this.groupsService.rejectAllPendingPosts(currentUser, id, dto);
  }

  @Post(':id/posts/:postId/approve')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã duyệt bài viết trong hội nhóm')
  async approvePost(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Param('postId', VietnameseParseUUIDPipe) postId: string,
  ) {
    return this.groupsService.approvePost(currentUser, id, postId);
  }

  @Post(':id/posts/:postId/reject')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã từ chối bài viết chờ duyệt')
  async rejectPost(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Param('postId', VietnameseParseUUIDPipe) postId: string,
    @Body() dto: RejectGroupPostDto,
  ) {
    await this.groupsService.rejectPost(currentUser, id, postId, dto);
    return null;
  }

  @Post(':id/posts/:postId/pin')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã ghim bài viết lên đầu nhóm')
  async pinPost(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Param('postId', VietnameseParseUUIDPipe) postId: string,
  ) {
    return this.groupsService.pinPost(currentUser, id, postId);
  }

  @Delete(':id/posts/:postId/pin')
  @ResponseMessage('Đã bỏ ghim bài viết')
  async unpinPost(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Param('postId', VietnameseParseUUIDPipe) postId: string,
  ) {
    return this.groupsService.unpinPost(currentUser, id, postId);
  }
}
