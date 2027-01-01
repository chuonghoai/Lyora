import { Type } from 'class-transformer';
import {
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
import {
  ArrayMaxByLimit,
  MaxCharactersByLimit,
} from '../../system-settings/validators/content-limit.validators';
import { MessageConversationScope, MessageType } from '../enums/message.enums';

export class MessageAttachmentDto {
  @IsString({ message: 'Mã tệp đính kèm không hợp lệ' })
  @MaxLength(255, { message: 'Mã tệp đính kèm quá dài' })
  id: string;

  @IsIn(['IMAGE', 'VIDEO', 'AUDIO', 'FILE'], {
    message: 'Loại tệp đính kèm chỉ hỗ trợ IMAGE, VIDEO, AUDIO hoặc FILE',
  })
  type: 'IMAGE' | 'VIDEO' | 'AUDIO' | 'FILE';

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
  @MaxCharactersByLimit('messageMaxCharacters', 'Nội dung tin nhắn')
  content?: string;

  @IsOptional()
  @IsArray({ message: 'Danh sách tệp đính kèm không hợp lệ' })
  @ArrayMaxByLimit('messageMaxFiles', 'Mỗi tin nhắn')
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
