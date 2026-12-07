import { IsEnum, IsIn, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import { PostMediaType, PostVisibility } from '../enums/post.enums';

export class PostQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(PostVisibility, { message: 'Chế độ hiển thị không hợp lệ' })
  visibility?: PostVisibility;

  @IsOptional()
  @IsUUID('4', { message: 'Mã tác giả không hợp lệ' })
  authorId?: string;

  @IsOptional()
  @IsIn(['all', 'mine', 'friends', 'saved'], {
    message: 'Bộ lọc bài viết không hợp lệ',
  })
  filter?: 'all' | 'mine' | 'friends' | 'saved';

  /**
   * `latest` (mặc định): mới nhất trước.
   * `recommended`: xếp hạng theo đề xuất cho bảng tin (chỉ áp dụng cho filter all/friends,
   * không kèm search/authorId/visibility/mediaType; các trường hợp khác tự về `latest`).
   */
  @IsOptional()
  @IsIn(['latest', 'recommended'], {
    message: 'Kiểu sắp xếp bài viết không hợp lệ',
  })
  sort?: 'latest' | 'recommended';

  @IsOptional()
  @IsEnum(PostMediaType, { message: 'Loại phương tiện lọc không hợp lệ' })
  mediaType?: PostMediaType;
}
