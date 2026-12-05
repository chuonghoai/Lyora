import {
  BadRequestException,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ApiResponseDto } from '../../common/dto/api-response.dto';
import { UserRole } from '../../common/enums/role.enum';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { VietnameseParseUUIDPipe } from '../../common/pipes/vietnamese-parse-uuid.pipe';
import { GetConversationMediaQueryDto } from './dto/get-conversation-media-query.dto';
import { GetMessagesQueryDto } from './dto/get-messages-query.dto';
import { MessageConversationScope } from './enums/message.enums';
import {
  isAllowedMessageMimeType,
  MAX_MESSAGE_UPLOAD_FILE_SIZE,
  MAX_MESSAGE_UPLOAD_FILES,
  MessagesService,
} from './messages.service';

function parseConversationScope(rawScope: string): MessageConversationScope {
  const normalized = rawScope.trim().toUpperCase();
  if (normalized === String(MessageConversationScope.SOCIAL)) {
    return MessageConversationScope.SOCIAL;
  }
  if (normalized === String(MessageConversationScope.SUPPORT)) {
    return MessageConversationScope.SUPPORT;
  }
  throw new BadRequestException(
    'Phạm vi hội thoại không hợp lệ (chỉ chấp nhận SOCIAL hoặc SUPPORT)',
  );
}

@Controller('messages')
@Roles(UserRole.CLIENT, UserRole.ADMIN)
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  @Post('upload')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Tải tệp phương tiện tin nhắn lên thành công')
  @UseInterceptors(
    FilesInterceptor('files', MAX_MESSAGE_UPLOAD_FILES, {
      storage: memoryStorage(),
      limits: {
        fileSize: MAX_MESSAGE_UPLOAD_FILE_SIZE,
        files: MAX_MESSAGE_UPLOAD_FILES,
      },
      fileFilter: (_req, file, callback) => {
        if (!isAllowedMessageMimeType(file.mimetype)) {
          callback(
            new BadRequestException(
              'Chỉ hỗ trợ ảnh (JPG, PNG, WEBP, GIF), video (MP4, WEBM) và âm thanh (WEBM, MP3, WAV, OGG, M4A)',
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
    return this.messagesService.uploadMessageMedia(files);
  }

  @Get('unread-summary')
  @ResponseMessage('Lấy thống kê tin nhắn chưa đọc thành công')
  async getUnreadSummary(@CurrentUser() currentUser: AuthenticatedUser) {
    return this.messagesService.getUnreadSummary({
      id: currentUser.id,
      role: currentUser.role,
    });
  }

  @Get('post-preview/:postId')
  @ResponseMessage('Lấy thông tin bài viết chia sẻ thành công')
  async getPostPreview(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('postId', VietnameseParseUUIDPipe) postId: string,
  ) {
    return this.messagesService.resolvePostPreview(
      { id: currentUser.id, role: currentUser.role },
      postId,
    );
  }

  @Post(':scope/:conversationId/read')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đánh dấu hội thoại đã đọc thành công')
  async markConversationRead(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('scope') rawScope: string,
    @Param('conversationId', VietnameseParseUUIDPipe) conversationId: string,
  ) {
    const scope = parseConversationScope(rawScope);
    return this.messagesService.markConversationRead(
      { id: currentUser.id, role: currentUser.role },
      scope,
      conversationId,
    );
  }

  @Get(':scope/:conversationId/media')
  @ResponseMessage('Lấy danh sách phương tiện và bài viết hội thoại thành công')
  async getConversationMedia(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('scope') rawScope: string,
    @Param('conversationId', VietnameseParseUUIDPipe) conversationId: string,
    @Query() query: GetConversationMediaQueryDto,
  ) {
    const scope = parseConversationScope(rawScope);
    const result = await this.messagesService.getConversationMedia(
      { id: currentUser.id, role: currentUser.role },
      scope,
      conversationId,
      query,
    );
    return new ApiResponseDto(
      true,
      'Lấy danh sách phương tiện và bài viết hội thoại thành công',
      result,
    );
  }

  @Get(':scope/:conversationId')
  @ResponseMessage('Lấy lịch sử tin nhắn cuộc hội thoại thành công')
  async getMessages(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('scope') rawScope: string,
    @Param('conversationId', VietnameseParseUUIDPipe) conversationId: string,
    @Query() query: GetMessagesQueryDto,
  ) {
    const scope = parseConversationScope(rawScope);
    return this.messagesService.getMessages(
      { id: currentUser.id, role: currentUser.role },
      scope,
      conversationId,
      query,
    );
  }
}
