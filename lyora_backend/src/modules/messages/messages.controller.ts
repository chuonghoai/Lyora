import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ApiResponseDto } from '../../common/dto/api-response.dto';
import { UserRole } from '../../common/enums/role.enum';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { VietnameseParseUUIDPipe } from '../../common/pipes/vietnamese-parse-uuid.pipe';
import { LimitedUploadInterceptor } from '../system-settings/interceptors/limited-upload.interceptor';
import { CreateMessageSummaryDto } from './dto/create-message-summary.dto';
import { GetConversationMediaQueryDto } from './dto/get-conversation-media-query.dto';
import { GetMessagesQueryDto } from './dto/get-messages-query.dto';
import { ReactMessageBodyDto } from './dto/react-message.dto';
import {
  MessageConversationScope,
  MessageReactionType,
} from './enums/message.enums';
import { MessageSummaryService } from './message-summary.service';
import { isAllowedMessageMimeType, MessagesService } from './messages.service';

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
  constructor(
    private readonly messagesService: MessagesService,
    private readonly messageSummaryService: MessageSummaryService,
  ) {}

  @Post('upload')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Tải tệp phương tiện tin nhắn lên thành công')
  @UseInterceptors(
    LimitedUploadInterceptor({
      field: 'files',
      sizeLimitKey: 'messageMaxFileSizeMb',
      countLimitKey: 'messageMaxFiles',
      fileFilter: (_req, file, callback) => {
        if (!isAllowedMessageMimeType(file.mimetype)) {
          callback(
            new BadRequestException(
              'Chỉ hỗ trợ ảnh (JPG, PNG, WEBP, GIF), video (MP4, WEBM), âm thanh (WEBM, MP3, WAV, OGG, M4A) và tài liệu (PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, TXT, ZIP)',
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

  @Get(':messageId/reactions')
  @ResponseMessage('Lấy danh sách cảm xúc tin nhắn thành công')
  async getMessageReactions(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('messageId', VietnameseParseUUIDPipe) messageId: string,
  ) {
    return this.messagesService.getMessageReactions(
      { id: currentUser.id, role: currentUser.role },
      messageId,
    );
  }

  @Post(':messageId/reactions')
  @Throttle({ default: { limit: 60, ttl: 10000 } })
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Thả cảm xúc tin nhắn thành công')
  async reactToMessage(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('messageId', VietnameseParseUUIDPipe) messageId: string,
    @Body() dto: ReactMessageBodyDto,
  ) {
    return this.messagesService.reactToMessage(
      { id: currentUser.id, role: currentUser.role },
      messageId,
      dto.type,
    );
  }

  @Delete(':messageId/reactions')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã gỡ cảm xúc tin nhắn')
  async removeMessageReaction(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('messageId', VietnameseParseUUIDPipe) messageId: string,
    @Query('type') rawType?: string,
  ) {
    let parsedType: MessageReactionType | undefined;
    if (rawType && rawType.trim().length > 0) {
      const normalized = rawType.trim().toUpperCase();
      if (
        !Object.values(MessageReactionType).includes(
          normalized as MessageReactionType,
        )
      ) {
        throw new BadRequestException('Loại cảm xúc cần gỡ không hợp lệ');
      }
      parsedType = normalized as MessageReactionType;
    }
    return this.messagesService.removeMessageReaction(
      { id: currentUser.id, role: currentUser.role },
      messageId,
      parsedType,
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

  @Post(':messageId/recall')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Đã thu hồi tin nhắn')
  async recallMessage(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('messageId', VietnameseParseUUIDPipe) messageId: string,
  ) {
    return this.messagesService.recallMessage(
      { id: currentUser.id, role: currentUser.role },
      messageId,
    );
  }

  @Get(':scope/:conversationId/search')
  @ResponseMessage('Tìm kiếm tin nhắn trong hội thoại thành công')
  async searchMessages(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('scope') rawScope: string,
    @Param('conversationId', VietnameseParseUUIDPipe) conversationId: string,
    @Query('q') q = '',
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const scope = parseConversationScope(rawScope);
    return this.messagesService.searchMessages(
      { id: currentUser.id, role: currentUser.role },
      scope,
      conversationId,
      q,
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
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

  @Get('SOCIAL/:conversationId/summaries')
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Lấy danh sách tóm tắt tin nhắn thành công')
  async getConversationSummaries(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('conversationId', VietnameseParseUUIDPipe) conversationId: string,
  ) {
    return this.messageSummaryService.getSummariesForConversation(
      { id: currentUser.id, role: currentUser.role },
      conversationId,
    );
  }

  @Get('SOCIAL/:conversationId/summaries/:summaryId')
  @Roles(UserRole.CLIENT)
  @ResponseMessage('Lấy chi tiết bản tóm tắt tin nhắn thành công')
  async getConversationSummaryById(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('conversationId', VietnameseParseUUIDPipe) conversationId: string,
    @Param('summaryId', VietnameseParseUUIDPipe) summaryId: string,
  ) {
    return this.messageSummaryService.getSummaryById(
      { id: currentUser.id, role: currentUser.role },
      conversationId,
      summaryId,
    );
  }

  @Post('SOCIAL/:conversationId/summaries')
  @Roles(UserRole.CLIENT)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Tóm tắt tin nhắn bằng AI thành công')
  async createConversationSummary(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('conversationId', VietnameseParseUUIDPipe) conversationId: string,
    @Body() dto: CreateMessageSummaryDto,
  ) {
    return this.messageSummaryService.createSummary(
      { id: currentUser.id, role: currentUser.role },
      conversationId,
      dto,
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
