import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

export type AiMediaFilterType = 'ALL' | 'IMAGE' | 'AUDIO' | 'POST';

export class GetAiMediaQueryDto {
  @IsOptional()
  @IsIn(['ALL', 'IMAGE', 'AUDIO', 'POST'], {
    message: 'Bộ lọc phương tiện chỉ hỗ trợ ALL, IMAGE, AUDIO hoặc POST',
  })
  type?: AiMediaFilterType;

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
