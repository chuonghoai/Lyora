import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class SearchAdminsQueryDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: 'Từ khóa tìm kiếm quản trị viên phải là chuỗi ký tự' })
  @MaxLength(100, {
    message: 'Từ khóa tìm kiếm không được vượt quá 100 ký tự',
  })
  search?: string;

  @IsOptional()
  @IsUUID('all', { message: 'Mã hội thoại loại trừ không hợp lệ' })
  excludeConversationId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Số lượng kết quả phải là số nguyên' })
  @Min(1, { message: 'Số lượng kết quả tối thiểu là 1' })
  @Max(50, { message: 'Số lượng kết quả tối đa là 50' })
  limit: number = 20;
}
