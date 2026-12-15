import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import { UserRole } from '../../../common/enums/role.enum';
import { PostModerationStatus, PostVisibility } from '../enums/post.enums';

export type AdminPostStatusQuery = 'ALL' | PostModerationStatus;

export class AdminPostQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['ALL', PostModerationStatus.ACTIVE, PostModerationStatus.HIDDEN], {
    message: 'Trạng thái kiểm duyệt không hợp lệ',
  })
  status?: AdminPostStatusQuery;

  @IsOptional()
  @IsEnum(PostVisibility, { message: 'Chế độ hiển thị không hợp lệ' })
  visibility?: PostVisibility;

  @IsOptional()
  @IsEnum(UserRole, { message: 'Vai trò tác giả không hợp lệ' })
  authorRole?: UserRole;

  @IsOptional()
  @IsIn(['true', 'false'], { message: 'Bộ lọc phương tiện không hợp lệ' })
  hasMedia?: 'true' | 'false';

  @IsOptional()
  @IsString({ message: 'Hashtag lọc phải là chuỗi ký tự' })
  @MaxLength(60, { message: 'Hashtag lọc tối đa 60 ký tự' })
  hashtag?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }): unknown => {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }
    if (typeof value === 'string') {
      const items = value
        .split(',')
        .map((item) => item.trim())
        .filter((item) => item.length > 0);
      return items.length > 0 ? items : undefined;
    }
    if (Array.isArray(value)) {
      const flattened: unknown[] = value.flatMap((entry: unknown) =>
        typeof entry === 'string'
          ? entry.split(',').map((part) => part.trim())
          : [entry],
      );
      const filtered = flattened.filter(
        (entry) => typeof entry !== 'string' || entry.length > 0,
      );
      return filtered.length > 0 ? filtered : undefined;
    }
    return value;
  })
  @IsArray({ message: 'Danh sách hashtag lọc không hợp lệ' })
  @ArrayMaxSize(30, { message: 'Chỉ được lọc tối đa 30 hashtag cùng lúc' })
  @IsString({ each: true, message: 'Mỗi hashtag lọc phải là chuỗi ký tự' })
  @MaxLength(60, { each: true, message: 'Mỗi hashtag lọc tối đa 60 ký tự' })
  hashtags?: string[];
}
