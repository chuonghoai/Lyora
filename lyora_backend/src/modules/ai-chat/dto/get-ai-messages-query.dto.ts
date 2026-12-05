import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class GetAiMessagesQueryDto {
  @IsOptional()
  @IsUUID('4', { message: 'Mã tin nhắn phân trang không hợp lệ' })
  beforeId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Số lượng tin nhắn phải là số nguyên' })
  @Min(1, { message: 'Số lượng tin nhắn tối thiểu là 1' })
  @Max(100, { message: 'Số lượng tin nhắn tối đa là 100' })
  limit?: number;
}
