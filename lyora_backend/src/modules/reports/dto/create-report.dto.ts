import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { ReportReason, ReportTargetType } from '../enums/report.enums';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateReportDto {
  @IsEnum(ReportTargetType, {
    message: 'Loại đối tượng báo cáo không hợp lệ',
  })
  targetType: ReportTargetType;

  @IsUUID('4', { message: 'Mã đối tượng báo cáo không hợp lệ' })
  targetId: string;

  @IsEnum(ReportReason, { message: 'Vui lòng chọn lý do báo cáo hợp lệ' })
  reason: ReportReason;

  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'Mô tả chi tiết phải là chuỗi ký tự' })
  @MaxLength(1000, { message: 'Mô tả chi tiết tối đa 1000 ký tự' })
  description?: string;
}
