import { IsEnum, IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import { GroupJoinPolicy, GroupPrivacy } from '../enums/group.enums';

export class AdminGroupQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(GroupPrivacy, { message: 'Quyền riêng tư nhóm không hợp lệ' })
  privacy?: GroupPrivacy;

  @IsOptional()
  @IsEnum(GroupJoinPolicy, { message: 'Chế độ gia nhập nhóm không hợp lệ' })
  joinPolicy?: GroupJoinPolicy;

  @IsOptional()
  @IsIn(['ALL', 'ACTIVE', 'LOCKED', 'VIOLATED'], {
    message: 'Trạng thái hội nhóm không hợp lệ',
  })
  status?: 'ALL' | 'ACTIVE' | 'LOCKED' | 'VIOLATED';

  @IsOptional()
  @IsIn(['true', 'false'], {
    message: 'Bộ lọc kiểm duyệt bài viết không hợp lệ',
  })
  requirePostApproval?: 'true' | 'false';
}

export class AdminGroupPostsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['ALL', 'ACTIVE', 'HIDDEN', 'VIOLATED', 'PINNED'], {
    message: 'Bộ lọc bài viết trong hội nhóm không hợp lệ',
  })
  filter?: 'ALL' | 'ACTIVE' | 'HIDDEN' | 'VIOLATED' | 'PINNED';
}
