import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class RejectGroupPostDto {
  @IsString({ message: 'Lý do từ chối phải là chuỗi ký tự' })
  @MinLength(5, { message: 'Vui lòng nhập lý do từ chối tối thiểu 5 ký tự' })
  @MaxLength(500, { message: 'Lý do từ chối tối đa 500 ký tự' })
  reason: string;
}

export class RejectJoinRequestDto {
  @IsOptional()
  @IsString({ message: 'Lý do từ chối phải là chuỗi ký tự' })
  @MaxLength(500, { message: 'Lý do từ chối tối đa 500 ký tự' })
  reason?: string;
}
