import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { HashtagStatus } from '../enums/hashtag-status.enum';

export class ModerateHashtagDto {
  @IsEnum(HashtagStatus, {
    message: 'Trạng thái kiểm duyệt hashtag không hợp lệ',
  })
  status: HashtagStatus;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: 'Lý do kiểm duyệt phải là chuỗi ký tự' })
  @MaxLength(500, { message: 'Lý do kiểm duyệt tối đa 500 ký tự' })
  reason?: string;
}
