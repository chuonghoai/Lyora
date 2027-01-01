import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { OptionalAuth } from '../../common/decorators/optional-auth.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { LimitedUploadInterceptor } from '../system-settings/interceptors/limited-upload.interceptor';
import { CreatePostCommentDto } from './dto/create-post-comment.dto';
import { CreatePostDto } from './dto/create-post.dto';
import { MyActivityQueryDto } from './dto/my-activity-query.dto';
import { CreatePostAppealDto } from './dto/post-appeal.dto';
import {
  PostCommentsQueryDto,
  PostReactionsQueryDto,
  PostSharesQueryDto,
} from './dto/post-interactions-query.dto';
import { PostQueryDto } from './dto/post-query.dto';
import { ReactPostDto } from './dto/react-post.dto';
import { SharePostDto } from './dto/share-post.dto';
import { SuggestPostContentDto } from './dto/suggest-post-content.dto';
import { SubmitPostModerationReviewDto } from './dto/post-moderation-review.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { PostsService } from './posts.service';
import { PostAiSuggestionService } from './services/post-ai-suggestion.service';
import {
  isAllowedMimeType,
  MediaUploadService,
} from './services/media-upload.service';

@Controller('posts')
export class PostsController {
  constructor(
    private readonly postsService: PostsService,
    private readonly mediaUploadService: MediaUploadService,
    private readonly postAiSuggestionService: PostAiSuggestionService,
  ) {}

  @Post('upload')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Tải tệp lên thành công')
  @UseInterceptors(
    LimitedUploadInterceptor({
      field: 'files',
      sizeLimitKey: 'postMaxFileSizeMb',
      countLimitKey: 'postMaxFiles',
      fileFilter: (_req, file, callback) => {
        if (!isAllowedMimeType(file.mimetype)) {
          callback(
            new BadRequestException(
              'Chỉ hỗ trợ ảnh (JPG, PNG, WEBP, GIF), video (MP4, WEBM) và âm thanh (WEBM, MP3, WAV, OGG)',
            ),
            false,
          );
          return;
        }
        callback(null, true);
      },
    }),
  )
  async uploadMedia(@UploadedFiles() files: Express.Multer.File[]) {
    return this.mediaUploadService.uploadFiles(files);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Đăng bài viết thành công')
  async create(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body() dto: CreatePostDto,
  ) {
    return this.postsService.create(currentUser, dto);
  }

  @Get()
  @OptionalAuth()
  @ResponseMessage('Lấy danh sách bài viết thành công')
  async findAll(
    @CurrentUser() currentUser: AuthenticatedUser | undefined,
    @Query() query: PostQueryDto,
  ) {
    return this.postsService.findAllPaginated(currentUser, query);
  }

  @Get('my-activity')
  @ResponseMessage('Lấy lịch sử hoạt động thành công')
  async getMyActivity(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Query() query: MyActivityQueryDto,
  ) {
    return this.postsService.getMyActivity(currentUser, query);
  }

  @Post('ai-suggestions')
  @Throttle({ default: { limit: 6, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Tạo gợi ý nội dung thành công')
  @UseInterceptors(
    LimitedUploadInterceptor({
      field: 'files',
      sizeLimitKey: 'postMaxFileSizeMb',
      countLimitKey: 'postMaxFiles',
      fileFilter: (_req, file, callback) => {
        if (!isAllowedMimeType(file.mimetype)) {
          callback(
            new BadRequestException(
              'Chỉ hỗ trợ ảnh (JPG, PNG, WEBP, GIF), video (MP4, WEBM) và âm thanh (WEBM, MP3, WAV, OGG)',
            ),
            false,
          );
          return;
        }
        callback(null, true);
      },
    }),
  )
  async suggestContent(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body() dto: SuggestPostContentDto,
    @UploadedFiles() files?: Express.Multer.File[],
  ) {
    return this.postAiSuggestionService.suggest(currentUser, dto, files);
  }

  @Post('moderation-reviews')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Đã gửi bài viết tới quản trị viên để kiểm duyệt thủ công')
  async submitModerationReview(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body() dto: SubmitPostModerationReviewDto,
  ) {
    return this.postsService.submitModerationReview(currentUser, dto);
  }

  @Post(':id/reactions')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Cập nhật cảm xúc bài viết thành công')
  async reactToPost(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ReactPostDto,
  ) {
    return this.postsService.reactToPost(currentUser, id, dto);
  }

  @Post(':id/comments')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Đăng bình luận thành công')
  async addComment(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: CreatePostCommentDto,
  ) {
    return this.postsService.addComment(currentUser, id, dto);
  }

  @Delete(':id/comments/:commentId')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã xóa bình luận thành công')
  async removeComment(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Param('commentId', new ParseUUIDPipe({ version: '4' })) commentId: string,
  ) {
    return this.postsService.removeComment(currentUser, id, commentId);
  }

  @Post(':id/comments/:commentId/reactions')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Cập nhật cảm xúc bình luận thành công')
  async reactToComment(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
    @Param('commentId') commentId: string,
    @Body() dto: ReactPostDto,
  ) {
    return this.postsService.reactToComment(currentUser, id, commentId, dto);
  }

  @Get(':id/comments/:commentId/reactions')
  @OptionalAuth()
  @ResponseMessage('Lấy danh sách cảm xúc bình luận thành công')
  async getCommentReactions(
    @CurrentUser() currentUser: AuthenticatedUser | undefined,
    @Param('id') id: string,
    @Param('commentId') commentId: string,
    @Query() query: PostReactionsQueryDto,
  ) {
    return this.postsService.getCommentReactions(
      currentUser,
      id,
      commentId,
      query,
    );
  }

  @Post(':id/share')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Chia sẻ bài viết thành công')
  async sharePost(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto?: SharePostDto,
  ) {
    return this.postsService.sharePost(currentUser, id, dto);
  }

  @Get(':id/reactions')
  @OptionalAuth()
  @ResponseMessage('Lấy danh sách cảm xúc bài viết thành công')
  async getReactions(
    @CurrentUser() currentUser: AuthenticatedUser | undefined,
    @Param('id') id: string,
    @Query() query: PostReactionsQueryDto,
  ) {
    return this.postsService.getPostReactions(currentUser, id, query);
  }

  @Get(':id/shares')
  @OptionalAuth()
  @ResponseMessage('Lấy danh sách người đã chia sẻ bài viết thành công')
  async getShares(
    @CurrentUser() currentUser: AuthenticatedUser | undefined,
    @Param('id') id: string,
    @Query() query: PostSharesQueryDto,
  ) {
    return this.postsService.getPostShares(currentUser, id, query);
  }

  @Get(':id/comments')
  @OptionalAuth()
  @ResponseMessage('Lấy danh sách bình luận bài viết thành công')
  async getComments(
    @CurrentUser() currentUser: AuthenticatedUser | undefined,
    @Param('id') id: string,
    @Query() query: PostCommentsQueryDto,
  ) {
    return this.postsService.getPostComments(currentUser, id, query);
  }

  @Post(':id/hide')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã ẩn bài viết khỏi bảng tin')
  async hidePost(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.postsService.hidePostFromFeed(currentUser, id);
  }

  @Delete(':id/hide')
  @ResponseMessage('Đã hiển thị lại bài viết')
  async unhidePost(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.postsService.unhidePostFromFeed(currentUser, id);
  }

  @Post(':id/bookmark')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Cập nhật trạng thái lưu bài viết thành công')
  async toggleBookmark(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.postsService.toggleBookmark(currentUser, id);
  }

  @Post(':id/appeals')
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Gửi khiếu nại bài viết thành công')
  async createAppeal(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: CreatePostAppealDto,
  ) {
    return this.postsService.createAppeal(currentUser, id, dto);
  }

  @Get(':id')
  @OptionalAuth()
  @ResponseMessage('Lấy chi tiết bài viết thành công')
  async findOne(
    @CurrentUser() currentUser: AuthenticatedUser | undefined,
    @Param('id') id: string,
  ) {
    return this.postsService.findOne(currentUser, id);
  }

  @Patch(':id')
  @ResponseMessage('Cập nhật bài viết thành công')
  async update(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdatePostDto,
  ) {
    return this.postsService.update(currentUser, id, dto);
  }

  @Delete(':id')
  @ResponseMessage('Xóa bài viết thành công')
  async remove(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    await this.postsService.remove(currentUser, id);
    return null;
  }
}
