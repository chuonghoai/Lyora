import { IsIn } from 'class-validator';

export class RespondGroupInvitationDto {
  @IsIn(['ACCEPT', 'DECLINE'], {
    message: 'Hành động phản hồi lời mời không hợp lệ',
  })
  action: 'ACCEPT' | 'DECLINE';
}
