import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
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
import {
  AdminGroupReasonDto,
  AdminUpdateGroupSettingsDto,
} from './dto/admin-group-moderation.dto';
import {
  AdminGroupPostsQueryDto,
  AdminGroupQueryDto,
} from './dto/admin-group-query.dto';
import { GroupMemberQueryDto } from './dto/group-member-query.dto';
import { AdminGroupsService } from './services/admin-groups.service';

@Controller('admin/groups')
@UseGuards(RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminGroupsController {
  constructor(private readonly adminGroupsService: AdminGroupsService) {}

  @Get('statistics')
  @ResponseMessage('Lấy thống kê hội nhóm cộng đồng thành công')
  async getStatistics() {
    return this.adminGroupsService.getStatistics();
  }

  @Get()
  @ResponseMessage('Lấy danh sách hội nhóm quản trị thành công')
  async findAll(@Query() query: AdminGroupQueryDto) {
    return this.adminGroupsService.findAllPaginated(query);
  }

  @Get(':id')
  @ResponseMessage('Lấy chi tiết hội nhóm thành công')
  async findOne(@Param('id', VietnameseParseUUIDPipe) id: string) {
    return this.adminGroupsService.findOneDetail(id);
  }

  @Get(':id/members')
  @ResponseMessage('Lấy danh sách thành viên hội nhóm thành công')
  async getMembers(
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Query() query: GroupMemberQueryDto,
  ) {
    return this.adminGroupsService.getGroupMembers(id, query);
  }

  @Get(':id/posts')
  @ResponseMessage('Lấy danh sách bài viết trong hội nhóm thành công')
  async getPosts(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Query() query: AdminGroupPostsQueryDto,
  ) {
    return this.adminGroupsService.getGroupPosts(adminUser, id, query);
  }

  @Patch(':id/lock')
  @ResponseMessage('Đã tạm khóa hội nhóm thành công')
  async lockGroup(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: AdminGroupReasonDto,
  ) {
    return this.adminGroupsService.lockGroup(adminUser, id, dto);
  }

  @Patch(':id/unlock')
  @ResponseMessage('Đã mở khóa hội nhóm thành công')
  async unlockGroup(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
  ) {
    return this.adminGroupsService.unlockGroup(adminUser, id);
  }

  @Patch(':id/violation')
  @ResponseMessage(
    'Đã đánh dấu vi phạm hội nhóm và gửi thông báo cho ban quản trị nhóm',
  )
  async flagGroupViolation(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: AdminGroupReasonDto,
  ) {
    return this.adminGroupsService.flagGroupViolation(adminUser, id, dto);
  }

  @Patch(':id/violation/clear')
  @ResponseMessage('Đã gỡ đánh dấu vi phạm hội nhóm')
  async clearGroupViolation(@Param('id', VietnameseParseUUIDPipe) id: string) {
    return this.adminGroupsService.clearGroupViolation(id);
  }

  @Patch(':id/avatar-violation')
  @ResponseMessage(
    'Đã đánh dấu vi phạm ảnh đại diện nhóm và gửi thông báo cho ban quản trị nhóm',
  )
  async flagAvatarViolation(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: AdminGroupReasonDto,
  ) {
    return this.adminGroupsService.flagAvatarViolation(adminUser, id, dto);
  }

  @Patch(':id/avatar-violation/clear')
  @ResponseMessage('Đã gỡ đánh dấu vi phạm ảnh đại diện nhóm')
  async clearAvatarViolation(@Param('id', VietnameseParseUUIDPipe) id: string) {
    return this.adminGroupsService.clearAvatarViolation(id);
  }

  @Patch(':id/cover-violation')
  @ResponseMessage(
    'Đã đánh dấu vi phạm ảnh bìa nhóm và gửi thông báo cho ban quản trị nhóm',
  )
  async flagCoverViolation(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: AdminGroupReasonDto,
  ) {
    return this.adminGroupsService.flagCoverViolation(adminUser, id, dto);
  }

  @Patch(':id/cover-violation/clear')
  @ResponseMessage('Đã gỡ đánh dấu vi phạm ảnh bìa nhóm')
  async clearCoverViolation(@Param('id', VietnameseParseUUIDPipe) id: string) {
    return this.adminGroupsService.clearCoverViolation(id);
  }

  @Patch(':id/settings')
  @ResponseMessage('Cập nhật cấu hình hội nhóm thành công')
  async updateSettings(
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: AdminUpdateGroupSettingsDto,
  ) {
    return this.adminGroupsService.updateGroupSettings(id, dto);
  }

  @Delete(':id')
  @ResponseMessage('Đã giải tán hội nhóm thành công')
  async removeGroup(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: AdminGroupReasonDto,
  ) {
    await this.adminGroupsService.removeGroup(adminUser, id, dto);
    return null;
  }
}
