import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { SupportRequestStatus } from '../enums/support.enums';

export class UpdateSupportRequestStatusDto {
  @IsEnum(SupportRequestStatus, {
    message: 'Trạng thái yêu cầu hỗ trợ không hợp lệ',
  })
  status: SupportRequestStatus;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: 'Ghi chú cập nhật trạng thái phải là chuỗi ký tự' })
  @MaxLength(500, {
    message: 'Ghi chú cập nhật trạng thái không được vượt quá 500 ký tự',
  })
  note?: string;
}
