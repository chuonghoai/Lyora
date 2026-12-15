import {
  Body,
  Controller,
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
import { FeatureHashtagDto } from './dto/feature-hashtag.dto';
import { AdminHashtagsQueryDto } from './dto/hashtag-query.dto';
import { ModerateHashtagDto } from './dto/moderate-hashtag.dto';
import { HashtagsService } from './hashtags.service';

@Controller('admin/hashtags')
@UseGuards(RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminHashtagsController {
  constructor(private readonly hashtagsService: HashtagsService) {}

  @Get()
  @ResponseMessage('Lấy danh sách hashtag quản trị thành công')
  async findAll(@Query() query: AdminHashtagsQueryDto) {
    return this.hashtagsService.getAdminHashtags(query);
  }

  @Patch(':id/moderate')
  @ResponseMessage('Cập nhật trạng thái kiểm duyệt hashtag thành công')
  async moderate(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: ModerateHashtagDto,
  ) {
    return this.hashtagsService.moderateHashtag(adminUser, id, dto);
  }

  @Patch(':id/feature')
  @ResponseMessage('Cập nhật ghim chủ đề nổi bật thành công')
  async feature(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: FeatureHashtagDto,
  ) {
    return this.hashtagsService.toggleFeatureHashtag(adminUser, id, dto);
  }
}
