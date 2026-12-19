import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

export const FRIEND_SUGGESTION_MODES = [
  'ALL',
  'NEARBY',
  'MUTUAL',
  'COMMON',
] as const;

export type FriendSuggestionMode = (typeof FRIEND_SUGGESTION_MODES)[number];

export class FriendSuggestionsQueryDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsIn(FRIEND_SUGGESTION_MODES, {
    message: 'Chế độ gợi ý bạn bè không hợp lệ',
  })
  mode?: FriendSuggestionMode = 'ALL';

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Bán kính phải là số nguyên (km)' })
  @Min(5, { message: 'Bán kính tối thiểu là 5 km' })
  @Max(100, { message: 'Bán kính tối đa là 100 km' })
  radiusKm?: number = 25;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Số trang phải là số nguyên dương' })
  @Min(1, { message: 'Số trang tối thiểu là 1' })
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Số lượng mỗi trang phải là số nguyên' })
  @Min(1, { message: 'Số lượng tối thiểu là 1' })
  @Max(24, { message: 'Số lượng tối đa mỗi trang là 24' })
  limit?: number = 12;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') {
      return ['true', '1', 'yes'].includes(value.trim().toLowerCase());
    }
    return false;
  })
  @IsBoolean({ message: 'Tham số làm mới không hợp lệ' })
  refresh?: boolean = false;
}
