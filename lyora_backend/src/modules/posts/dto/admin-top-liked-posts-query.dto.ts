import { Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import {
  PostModerationStatus,
  PostReactionType,
  PostVisibility,
} from '../enums/post.enums';

export type AdminTopLikedReactionTypeQuery = 'ALL' | PostReactionType;
export type AdminTopLikedStatusQuery = 'ALL' | PostModerationStatus;

export class AdminTopLikedPostsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Số lượng mỗi trang phải là số nguyên' })
  @Min(1, { message: 'Số lượng mỗi trang tối thiểu là 1' })
  @Max(50, { message: 'Số lượng mỗi trang tối đa là 50' })
  override limit: number = 10;

  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, {
    message: 'Tháng thống kê phải có định dạng YYYY-MM',
  })
  month?: string;

  @IsOptional()
  @IsIn(
    [
      'ALL',
      PostReactionType.LIKE,
      PostReactionType.LOVE,
      PostReactionType.HAHA,
      PostReactionType.WOW,
      PostReactionType.SAD,
      PostReactionType.ANGRY,
    ],
    { message: 'Loại cảm xúc lọc không hợp lệ' },
  )
  reactionType?: AdminTopLikedReactionTypeQuery;

  @IsOptional()
  @IsEnum(PostVisibility, { message: 'Chế độ hiển thị không hợp lệ' })
  visibility?: PostVisibility;

  @IsOptional()
  @IsIn(['ALL', PostModerationStatus.ACTIVE, PostModerationStatus.HIDDEN], {
    message: 'Trạng thái kiểm duyệt không hợp lệ',
  })
  status?: AdminTopLikedStatusQuery;
}
