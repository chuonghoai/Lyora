import { IsEnum, IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import { GroupPrivacy } from '../enums/group.enums';

export class GroupQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['discover', 'joined', 'managed', 'invited'], {
    message: 'Phạm vi danh sách hội nhóm không hợp lệ',
  })
  scope?: 'discover' | 'joined' | 'managed' | 'invited';

  @IsOptional()
  @IsEnum(GroupPrivacy, { message: 'Quyền riêng tư lọc không hợp lệ' })
  privacy?: GroupPrivacy;

  @IsOptional()
  @IsIn(['popular', 'recent'], {
    message: 'Tiêu chí sắp xếp hội nhóm không hợp lệ',
  })
  sortBy?: 'popular' | 'recent';
}
