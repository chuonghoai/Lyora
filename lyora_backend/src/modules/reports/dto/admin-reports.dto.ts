import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import {
  ReportAction,
  ReportReason,
  ReportStatus,
  ReportTargetType,
} from '../enums/report.enums';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class AdminReportsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['ALL', ...Object.values(ReportStatus)], {
    message: 'Trạng thái báo cáo không hợp lệ',
  })
  status?: 'ALL' | ReportStatus;

  @IsOptional()
  @IsIn(['ALL', ...Object.values(ReportTargetType)], {
    message: 'Loại đối tượng báo cáo không hợp lệ',
  })
  targetType?: 'ALL' | ReportTargetType;

  @IsOptional()
  @IsEnum(ReportReason, { message: 'Lý do báo cáo không hợp lệ' })
  reason?: ReportReason;
}

export class AdminReportCaseQueryDto {
  @IsEnum(ReportTargetType, {
    message: 'Loại đối tượng báo cáo không hợp lệ',
  })
  targetType: ReportTargetType;

  @IsUUID('4', { message: 'Mã đối tượng báo cáo không hợp lệ' })
  targetId: string;
}

export class ResolveReportCaseDto extends AdminReportCaseQueryDto {
  @IsIn(
    [
      'DISMISS',
      ReportAction.WARN,
      ReportAction.HIDE_POST,
      ReportAction.REMOVE_POST,
      ReportAction.LOCK_USER,
    ],
    { message: 'Hình thức xử lý không hợp lệ' },
  )
  action: 'DISMISS' | Exclude<ReportAction, ReportAction.NONE>;

  /** Ghi chú / lý do xử lý: gửi kèm thông báo cho người vi phạm và người báo cáo. */
  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'Ghi chú xử lý phải là chuỗi ký tự' })
  @MaxLength(500, { message: 'Ghi chú xử lý tối đa 500 ký tự' })
  note?: string;

  /** Với báo cáo bài viết: khóa luôn tài khoản tác giả. */
  @IsOptional()
  @IsBoolean({ message: 'Tùy chọn khóa tài khoản không hợp lệ' })
  lockOwner?: boolean;
}
