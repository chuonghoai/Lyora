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

export type NotificationReadStatusFilter = 'ALL' | 'UNREAD' | 'READ';

export class NotificationsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Số trang phải là số nguyên' })
  @Min(1, { message: 'Số trang tối thiểu là 1' })
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Số lượng mỗi trang phải là số nguyên' })
  @Min(1, { message: 'Số lượng mỗi trang tối thiểu là 1' })
  @Max(100, { message: 'Số lượng mỗi trang tối đa là 100' })
  limit?: number;

  @IsOptional()
  @IsString({ message: 'Từ khóa tìm kiếm phải là chuỗi ký tự' })
  @MaxLength(120, { message: 'Từ khóa tìm kiếm tối đa 120 ký tự' })
  search?: string;

  @IsOptional()
  @IsIn(['ALL', 'UNREAD', 'READ'], {
    message: 'Bộ lọc trạng thái thông báo không hợp lệ',
  })
  status?: NotificationReadStatusFilter;
}
