import { IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';

export class GroupMyPostsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['published', 'rejected'], {
    message: 'Trạng thái bài viết không hợp lệ',
  })
  status?: 'published' | 'rejected';
}
