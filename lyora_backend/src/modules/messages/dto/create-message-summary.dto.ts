import { IsOptional, IsUUID } from 'class-validator';

export class CreateMessageSummaryDto {
  @IsOptional()
  @IsUUID('4', { message: 'Mã tin nhắn neo không hợp lệ' })
  anchorMessageId?: string;
}
