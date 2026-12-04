import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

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
}
