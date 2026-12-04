import { IsUUID } from 'class-validator';

export class AddSupportMemberDto {
  @IsUUID('all', { message: 'Mã quản trị viên không hợp lệ' })
  adminId: string;
}
