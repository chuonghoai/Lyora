import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class UpdateAdminGroupSubjectDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: 'Tên nhóm hội thoại phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Vui lòng nhập tên nhóm hội thoại' })
  @MinLength(2, { message: 'Tên nhóm hội thoại tối thiểu 2 ký tự' })
  @MaxLength(120, {
    message: 'Tên nhóm hội thoại không được vượt quá 120 ký tự',
  })
  subject: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: 'Đường dẫn ảnh đại diện nhóm không hợp lệ' })
  @MaxLength(500, {
    message: 'Đường dẫn ảnh đại diện nhóm không được vượt quá 500 ký tự',
  })
  avatarUrl?: string | null;
}
