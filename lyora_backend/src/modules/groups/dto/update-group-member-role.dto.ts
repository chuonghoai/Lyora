import { IsEnum } from 'class-validator';
import { GroupMemberRole } from '../enums/group.enums';

export class UpdateGroupMemberRoleDto {
  @IsEnum(GroupMemberRole, { message: 'Vai trò thành viên nhóm không hợp lệ' })
  role: GroupMemberRole;
}
