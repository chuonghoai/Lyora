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
import { ApiResponseDto } from '../../common/dto/api-response.dto';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { UserRole } from '../../common/enums/role.enum';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { VietnameseParseUUIDPipe } from '../../common/pipes/vietnamese-parse-uuid.pipe';
import { AdminPostQueryDto } from './dto/admin-post-query.dto';
import { AdminTopLikedPostsQueryDto } from './dto/admin-top-liked-posts-query.dto';
import {
  FlagPostViolationDto,
  HidePostModerationDto,
  RemoveModerationReasonDto,
} from './dto/moderate-post.dto';
import {
  AdminPostAppealsQueryDto,
  RejectPostAppealDto,
} from './dto/post-appeal.dto';
import {
  AdminPostModerationReviewsQueryDto,
  ApprovePostModerationReviewDto,
  RejectPostModerationReviewDto,
} from './dto/post-moderation-review.dto';
import { AdminPostsService } from './services/admin-posts.service';

@Controller('admin/posts')
@UseGuards(RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminPostsController {
  constructor(private readonly adminPostsService: AdminPostsService) {}

  @Get('statistics')
  @ResponseMessage('Lấy thống kê bài viết thành công')
  async getStatistics() {
    return this.adminPostsService.getStatistics();
  }

  @Get('top-liked')
  @ResponseMessage('Lấy bảng xếp hạng lượt thích bài viết thành công')
  async getTopLikedPosts(@Query() query: AdminTopLikedPostsQueryDto) {
    const result = await this.adminPostsService.getTopLikedPosts(query);
    return new ApiResponseDto(
      true,
      'Lấy bảng xếp hạng lượt thích bài viết thành công',
      result,
      result.meta,
    );
  }

  @Get('appeals')
  @ResponseMessage('Lấy danh sách khiếu nại bài viết thành công')
  async getAppeals(@Query() query: AdminPostAppealsQueryDto) {
    return this.adminPostsService.getAppeals(query);
  }

  @Patch('appeals/:appealId/restore')
  @ResponseMessage('Đã khôi phục bài viết từ khiếu nại')
  async restoreAppeal(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('appealId', VietnameseParseUUIDPipe) appealId: string,
  ) {
    return this.adminPostsService.restoreAppeal(adminUser, appealId);
  }

  @Patch('appeals/:appealId/reject')
  @ResponseMessage('Đã gửi minh chứng phản hồi khiếu nại')
  async rejectAppeal(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('appealId', VietnameseParseUUIDPipe) appealId: string,
    @Body() dto: RejectPostAppealDto,
  ) {
    return this.adminPostsService.rejectAppeal(adminUser, appealId, dto);
  }

  @Get('moderation-reviews')
  @ResponseMessage('Lấy danh sách bài viết chờ duyệt AI thành công')
  async getModerationReviews(
    @Query() query: AdminPostModerationReviewsQueryDto,
  ) {
    return this.adminPostsService.getModerationReviews(query);
  }

  @Patch('moderation-reviews/:reviewId/approve')
  @ResponseMessage('Đã duyệt và xuất bản bài viết thành công')
  async approveModerationReview(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('reviewId', VietnameseParseUUIDPipe) reviewId: string,
    @Body() dto?: ApprovePostModerationReviewDto,
  ) {
    return this.adminPostsService.approveModerationReview(
      adminUser,
      reviewId,
      dto,
    );
  }

  @Patch('moderation-reviews/:reviewId/reject')
  @ResponseMessage('Đã từ chối yêu cầu đăng bài viết')
  async rejectModerationReview(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('reviewId', VietnameseParseUUIDPipe) reviewId: string,
    @Body() dto: RejectPostModerationReviewDto,
  ) {
    return this.adminPostsService.rejectModerationReview(
      adminUser,
      reviewId,
      dto,
    );
  }

  @Get()
  @ResponseMessage('Lấy danh sách bài viết quản trị thành công')
  async findAll(@Query() query: AdminPostQueryDto) {
    return this.adminPostsService.findAllPaginated(query);
  }

  @Get(':postId/appeals')
  @ResponseMessage('Lấy lịch sử khiếu nại bài viết thành công')
  async getPostAppealsHistory(
    @Param('postId', VietnameseParseUUIDPipe) postId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.adminPostsService.getPostAppealsHistory(postId, query);
  }

  @Get(':id')
  @ResponseMessage('Lấy chi tiết bài viết thành công')
  async findOne(@Param('id', VietnameseParseUUIDPipe) id: string) {
    return this.adminPostsService.findOneDetail(id);
  }

  @Patch(':id/hide')
  @ResponseMessage('Đã ẩn bài viết vi phạm')
  async hidePost(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: HidePostModerationDto,
  ) {
    return this.adminPostsService.hidePost(adminUser, id, dto);
  }

  @Patch(':id/restore')
  @ResponseMessage('Đã khôi phục hiển thị bài viết')
  async restorePost(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
  ) {
    return this.adminPostsService.restorePost(adminUser, id);
  }

  @Patch(':id/flag-violation')
  @ResponseMessage('Đã đánh dấu vi phạm bài viết và gửi thông báo cho tác giả')
  async flagViolation(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: FlagPostViolationDto,
  ) {
    return this.adminPostsService.flagPostViolation(adminUser, id, dto);
  }

  @Patch(':id/unflag-violation')
  @ResponseMessage('Đã gỡ đánh dấu vi phạm bài viết')
  async unflagViolation(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
  ) {
    return this.adminPostsService.unflagPostViolation(adminUser, id);
  }

  @Delete(':id')
  @ResponseMessage('Đã gỡ bỏ bài viết')
  async removePost(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('id', VietnameseParseUUIDPipe) id: string,
    @Body() dto: RemoveModerationReasonDto,
  ) {
    await this.adminPostsService.removePost(adminUser, id, dto);
    return null;
  }

  @Delete(':postId/comments/:commentId')
  @ResponseMessage('Đã gỡ bỏ bình luận vi phạm')
  async removeComment(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Param('postId', VietnameseParseUUIDPipe) postId: string,
    @Param('commentId', VietnameseParseUUIDPipe) commentId: string,
    @Body() dto: RemoveModerationReasonDto,
  ) {
    await this.adminPostsService.removeComment(
      adminUser,
      postId,
      commentId,
      dto,
    );
    return null;
  }
}
