import { IsUUID } from 'class-validator';

export class TransferAdminGroupOwnerDto {
  @IsUUID('all', {
    message: 'Mã quản trị viên nhận quyền trưởng nhóm không hợp lệ',
  })
  newOwnerId: string;
}
