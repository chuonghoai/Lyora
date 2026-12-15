import { IsEnum, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import { GroupMemberRole } from '../enums/group.enums';

export class GroupMemberQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(GroupMemberRole, { message: 'Vai trò thành viên không hợp lệ' })
  role?: GroupMemberRole;
}
