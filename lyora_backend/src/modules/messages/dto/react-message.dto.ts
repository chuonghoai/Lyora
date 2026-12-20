import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { MessageReactionType } from '../enums/message.enums';

export class ReactMessageDto {
  @IsUUID('4', { message: 'Mã tin nhắn không hợp lệ' })
  messageId: string;

  @IsEnum(MessageReactionType, {
    message:
      'Loại cảm xúc không hợp lệ (chỉ hỗ trợ LIKE, LOVE, HAHA, WOW, SAD, ANGRY)',
  })
  type: MessageReactionType;
}

export class ReactMessageBodyDto {
  @IsEnum(MessageReactionType, {
    message:
      'Loại cảm xúc không hợp lệ (chỉ hỗ trợ LIKE, LOVE, HAHA, WOW, SAD, ANGRY)',
  })
  type: MessageReactionType;
}

export class RemoveMessageReactionDto {
  @IsUUID('4', { message: 'Mã tin nhắn không hợp lệ' })
  messageId: string;

  @IsOptional()
  @IsEnum(MessageReactionType, {
    message:
      'Loại cảm xúc không hợp lệ (chỉ hỗ trợ LIKE, LOVE, HAHA, WOW, SAD, ANGRY)',
  })
  type?: MessageReactionType;
}
