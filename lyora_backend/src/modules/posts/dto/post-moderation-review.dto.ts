import { Transform } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import {
  PostAiModerationSeverity,
  PostModerationReviewActionType,
  PostModerationReviewStatus,
} from '../enums/post.enums';

export class SubmitPostModerationReviewDto {
  @IsUUID('4', {
    message: 'Mã phiên kiểm duyệt bài viết không hợp lệ hoặc đã hết hạn',
  })
  reviewToken: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: 'Ghi chú gửi quản trị viên phải là chuỗi ký tự' })
  @MaxLength(1000, {
    message: 'Ghi chú gửi quản trị viên tối đa 1000 ký tự',
  })
  authorNote?: string;
}

export type AdminPostModerationReviewStatusQuery =
  'ALL' | PostModerationReviewStatus;

export class AdminPostModerationReviewsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID('4', { message: 'Mã yêu cầu duyệt không hợp lệ' })
  reviewId?: string;

  @IsOptional()
  @IsIn(
    [
      'ALL',
      PostModerationReviewStatus.PENDING,
      PostModerationReviewStatus.APPROVED,
      PostModerationReviewStatus.REJECTED,
    ],
    { message: 'Trạng thái hàng chờ duyệt AI không hợp lệ' },
  )
  status?: AdminPostModerationReviewStatusQuery;

  @IsOptional()
  @IsIn(
    [
      PostAiModerationSeverity.LOW,
      PostAiModerationSeverity.MEDIUM,
      PostAiModerationSeverity.HIGH,
    ],
    { message: 'Mức độ vi phạm không hợp lệ' },
  )
  severity?: PostAiModerationSeverity;

  @IsOptional()
  @IsIn(
    [
      PostModerationReviewActionType.CREATE,
      PostModerationReviewActionType.UPDATE,
      PostModerationReviewActionType.SHARE,
    ],
    { message: 'Loại thao tác bài viết không hợp lệ' },
  )
  actionType?: PostModerationReviewActionType;
}

export class ApprovePostModerationReviewDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: 'Ghi chú duyệt phải là chuỗi ký tự' })
  @MaxLength(1000, { message: 'Ghi chú duyệt tối đa 1000 ký tự' })
  adminNote?: string;
}

export class RejectPostModerationReviewDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: 'Lý do từ chối phải là chuỗi ký tự' })
  @MinLength(5, { message: 'Lý do từ chối cần tối thiểu 5 ký tự' })
  @MaxLength(1000, { message: 'Lý do từ chối tối đa 1000 ký tự' })
  reason: string;
}
