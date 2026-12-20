import { ArrayMaxSize, ArrayMinSize, IsArray, IsUUID } from 'class-validator';

export class InviteGroupMembersDto {
  @IsArray({ message: 'Danh sách người được mời phải là mảng' })
  @ArrayMinSize(1, { message: 'Vui lòng chọn ít nhất một người để mời' })
  @ArrayMaxSize(20, { message: 'Chỉ có thể mời tối đa 20 người mỗi lần' })
  @IsUUID('4', { each: true, message: 'Mã người dùng được mời không hợp lệ' })
  userIds: string[];
}
