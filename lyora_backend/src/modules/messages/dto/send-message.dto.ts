import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { MessageConversationScope, MessageType } from '../enums/message.enums';

export const MAX_MESSAGE_ATTACHMENTS_PER_MESSAGE = 8;

export class MessageAttachmentDto {
  @IsString({ message: 'Mã tệp đính kèm không hợp lệ' })
  @MaxLength(255, { message: 'Mã tệp đính kèm quá dài' })
  id: string;

  @IsIn(['IMAGE', 'VIDEO', 'AUDIO'], {
    message: 'Loại tệp đính kèm chỉ hỗ trợ IMAGE, VIDEO hoặc AUDIO',
  })
  type: 'IMAGE' | 'VIDEO' | 'AUDIO';

  @IsUrl(
    { protocols: ['http', 'https'], require_protocol: true },
    { message: 'Đường dẫn tệp đính kèm không hợp lệ' },
  )
  @MaxLength(1000, { message: 'Đường dẫn tệp đính kèm quá dài' })
  url: string;

  @IsOptional()
  @IsUrl(
    { protocols: ['http', 'https'], require_protocol: true },
    { message: 'Đường dẫn ảnh thu nhỏ không hợp lệ' },
  )
  @MaxLength(1000, { message: 'Đường dẫn ảnh thu nhỏ quá dài' })
  thumbnailUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  fileName?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  mimeType?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  size?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  duration?: number | null;
}

export class SendMessageDto {
  @IsEnum(MessageConversationScope, {
    message: 'Phạm vi hội thoại không hợp lệ (SOCIAL hoặc SUPPORT)',
  })
  scope: MessageConversationScope;

  @IsUUID('4', { message: 'Mã cuộc hội thoại không hợp lệ' })
  conversationId: string;

  @IsEnum(MessageType, {
    message: 'Loại tin nhắn không hợp lệ',
  })
  type: MessageType;

  @IsOptional()
  @IsString({ message: 'Nội dung tin nhắn phải là chuỗi ký tự' })
  @MaxLength(5000, {
    message: 'Nội dung tin nhắn không được vượt quá 5000 ký tự',
  })
  content?: string;

  @IsOptional()
  @IsArray({ message: 'Danh sách tệp đính kèm không hợp lệ' })
  @ArrayMaxSize(MAX_MESSAGE_ATTACHMENTS_PER_MESSAGE, {
    message: `Mỗi tin nhắn chỉ hỗ trợ tối đa ${MAX_MESSAGE_ATTACHMENTS_PER_MESSAGE} tệp đính kèm`,
  })
  @ValidateNested({ each: true })
  @Type(() => MessageAttachmentDto)
  attachments?: MessageAttachmentDto[];

  @IsOptional()
  @IsUUID('4', { message: 'Mã bài viết chia sẻ không hợp lệ' })
  sharedPostId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Liên kết bài viết quá dài' })
  sharedPostUrl?: string;

  @IsOptional()
  @IsUUID('4', { message: 'Mã tin nhắn được trả lời không hợp lệ' })
  replyToMessageId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  clientMessageId?: string;
}
