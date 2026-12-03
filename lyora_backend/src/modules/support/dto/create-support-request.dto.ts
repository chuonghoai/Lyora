import { Transform } from 'class-transformer';
import { IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { SupportRequestCategory } from '../enums/support.enums';

export class CreateSupportRequestDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: 'Tiêu đề yêu cầu hỗ trợ phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Vui lòng nhập tiêu đề yêu cầu hỗ trợ' })
  @MaxLength(160, {
    message: 'Tiêu đề yêu cầu hỗ trợ không được vượt quá 160 ký tự',
  })
  title: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: 'Mô tả chi tiết phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Vui lòng nhập mô tả chi tiết vấn đề cần hỗ trợ' })
  @MaxLength(5000, {
    message: 'Mô tả chi tiết không được vượt quá 5000 ký tự',
  })
  description: string;

  @IsEnum(SupportRequestCategory, {
    message: 'Danh mục yêu cầu hỗ trợ không hợp lệ',
  })
  category: SupportRequestCategory;
}
