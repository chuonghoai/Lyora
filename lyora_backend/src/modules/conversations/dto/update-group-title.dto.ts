import { Transform } from 'class-transformer';
import {
  IsOptional,
  IsString,
  Length,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class UpdateGroupTitleDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }): unknown =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: 'Tên nhóm phải là chuỗi văn bản' })
  @Length(2, 100, { message: 'Tên nhóm phải có độ dài từ 2 đến 100 ký tự' })
  title?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Transform(({ value }: { value: unknown }): unknown =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: 'Đường dẫn ảnh đại diện nhóm không hợp lệ' })
  @MaxLength(500, {
    message: 'Đường dẫn ảnh đại diện nhóm không được vượt quá 500 ký tự',
  })
  avatarUrl?: string | null;
}
