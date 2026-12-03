import { IsEnum, IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import {
  SupportRequestCategory,
  SupportRequestStatus,
} from '../enums/support.enums';

export class SupportRequestsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['ALL', 'MINE'], {
    message: 'Phạm vi lọc chỉ chấp nhận ALL hoặc MINE',
  })
  scope?: 'ALL' | 'MINE';

  @IsOptional()
  @IsEnum(SupportRequestStatus, {
    message: 'Trạng thái yêu cầu hỗ trợ không hợp lệ',
  })
  status?: SupportRequestStatus;

  @IsOptional()
  @IsEnum(SupportRequestCategory, {
    message: 'Danh mục yêu cầu hỗ trợ không hợp lệ',
  })
  category?: SupportRequestCategory;
}
