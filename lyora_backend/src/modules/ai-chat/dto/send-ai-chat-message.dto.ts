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
import { AiMessageType } from '../enums/ai-chat.enums';

export const MAX_AI_CHAT_IMAGES_PER_MESSAGE = 4;

export class AiChatAttachmentDto {
  @IsString({ message: 'Mã tệp đính kèm không hợp lệ' })
  @MaxLength(255, { message: 'Mã tệp đính kèm quá dài' })
  id: string;

  @IsIn(['IMAGE', 'AUDIO'], {
    message:
      'Kênh Lyora AI chỉ hỗ trợ tệp đính kèm dạng hình ảnh hoặc âm thanh',
  })
  type: 'IMAGE' | 'AUDIO';

  @IsUrl(
    { protocols: ['https'], require_protocol: true },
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

export class SendAiChatMessageDto {
  @IsEnum(AiMessageType, {
    message: 'Loại tin nhắn không hợp lệ (chỉ hỗ trợ TEXT, IMAGE, AUDIO, POST)',
  })
  type: AiMessageType;

  @IsOptional()
  @IsString({ message: 'Nội dung tin nhắn phải là chuỗi ký tự' })
  @MaxLength(4000, {
    message: 'Nội dung tin nhắn gửi Lyora AI không được vượt quá 4000 ký tự',
  })
  content?: string;

  @IsOptional()
  @IsArray({ message: 'Danh sách tệp đính kèm không hợp lệ' })
  @ArrayMaxSize(MAX_AI_CHAT_IMAGES_PER_MESSAGE, {
    message: `Mỗi tin nhắn gửi Lyora AI hỗ trợ tối đa ${MAX_AI_CHAT_IMAGES_PER_MESSAGE} hình ảnh`,
  })
  @ValidateNested({ each: true })
  @Type(() => AiChatAttachmentDto)
  attachments?: AiChatAttachmentDto[];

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
