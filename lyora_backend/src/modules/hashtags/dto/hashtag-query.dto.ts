import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import { HashtagStatus } from '../enums/hashtag-status.enum';

export class HashtagTrendingQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Số lượng chủ đề phải là số nguyên' })
  @Min(1, { message: 'Số lượng chủ đề tối thiểu là 1' })
  @Max(20, { message: 'Số lượng chủ đề tối đa là 20' })
  limit: number = 7;
}

export class HashtagSuggestQueryDto {
  @IsOptional()
  @IsString({ message: 'Từ khóa gợi ý hashtag phải là chuỗi ký tự' })
  @MaxLength(60, { message: 'Từ khóa gợi ý hashtag tối đa 60 ký tự' })
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Số lượng gợi ý phải là số nguyên' })
  @Min(1, { message: 'Số lượng gợi ý tối thiểu là 1' })
  @Max(20, { message: 'Số lượng gợi ý tối đa là 20' })
  limit: number = 8;
}

export type AdminHashtagStatusQuery = 'ALL' | HashtagStatus;
export type AdminHashtagSortQuery = 'posts_desc' | 'recent_7d_desc' | 'newest';

export class AdminHashtagsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(
    ['ALL', HashtagStatus.ACTIVE, HashtagStatus.MUTED, HashtagStatus.BLOCKED],
    { message: 'Trạng thái hashtag không hợp lệ' },
  )
  status?: AdminHashtagStatusQuery;

  @IsOptional()
  @IsIn(['true', 'false'], { message: 'Bộ lọc chủ đề ghim không hợp lệ' })
  featuredOnly?: 'true' | 'false';

  @IsOptional()
  @IsIn(['posts_desc', 'recent_7d_desc', 'newest'], {
    message: 'Kiểu sắp xếp hashtag không hợp lệ',
  })
  sort?: AdminHashtagSortQuery;
}
