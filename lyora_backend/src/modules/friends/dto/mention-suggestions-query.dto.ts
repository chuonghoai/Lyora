import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class MentionSuggestionsQueryDto {
  @IsOptional()
  @IsString({ message: 'Từ khóa gợi ý nhắc đến phải là chuỗi ký tự' })
  @MaxLength(80, { message: 'Từ khóa gợi ý nhắc đến tối đa 80 ký tự' })
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Số lượng gợi ý phải là số nguyên' })
  @Min(1, { message: 'Số lượng gợi ý tối thiểu là 1' })
  @Max(20, { message: 'Số lượng gợi ý tối đa là 20' })
  limit: number = 8;
}
