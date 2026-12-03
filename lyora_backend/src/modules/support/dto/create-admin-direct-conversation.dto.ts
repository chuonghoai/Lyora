import { Transform } from 'class-transformer';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateAdminDirectConversationDto {
  @IsUUID('all', { message: 'Mã quản trị viên đích không hợp lệ' })
  targetAdminId: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: 'Tiêu đề hội thoại phải là chuỗi ký tự' })
  @MaxLength(200, {
    message: 'Tiêu đề hội thoại không được vượt quá 200 ký tự',
  })
  subject?: string;
}
