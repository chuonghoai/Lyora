import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsNotEmpty,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateAdminGroupConversationDto {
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

  @IsArray({ message: 'Danh sách quản trị viên thành viên không hợp lệ' })
  @ArrayMinSize(2, {
    message:
      'Vui lòng chọn ít nhất 2 quản trị viên khác để tạo nhóm (tổng tối thiểu 3 thành viên)',
  })
  @ArrayMaxSize(50, {
    message: 'Chỉ có thể thêm tối đa 50 quản trị viên khi tạo nhóm',
  })
  @IsUUID('all', {
    each: true,
    message: 'Mã quản trị viên thành viên không hợp lệ',
  })
  memberIds: string[];
}
