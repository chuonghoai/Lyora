import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

export type ConversationMediaFilterType =
  'ALL' | 'IMAGE' | 'VIDEO' | 'AUDIO' | 'POST';

export class GetConversationMediaQueryDto {
  @IsOptional()
  @IsIn(['ALL', 'IMAGE', 'VIDEO', 'AUDIO', 'POST'], {
    message: 'Bộ lọc phương tiện chỉ hỗ trợ ALL, IMAGE, VIDEO, AUDIO hoặc POST',
  })
  type?: ConversationMediaFilterType;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Số trang phải là số nguyên' })
  @Min(1, { message: 'Số trang tối thiểu là 1' })
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Giới hạn trang phải là số nguyên' })
  @Min(1, { message: 'Giới hạn tối thiểu là 1' })
  @Max(100, { message: 'Giới hạn tối đa là 100' })
  limit?: number;
}
