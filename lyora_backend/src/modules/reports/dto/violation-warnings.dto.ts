import { IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';

export type ViolationWarningStatusFilter = 'ALL' | 'UNREAD';

export class ViolationWarningsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['ALL', 'UNREAD'], {
    message: 'Trạng thái lọc phải là ALL hoặc UNREAD',
  })
  status?: ViolationWarningStatusFilter;
}
