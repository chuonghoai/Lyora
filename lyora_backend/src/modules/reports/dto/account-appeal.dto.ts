import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import { AccountAppealStatus } from '../enums/report.enums';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** Người dùng bị khóa không đăng nhập được nên xác thực lại bằng email + mật khẩu. */
export class AccountAppealCredentialsDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Email không hợp lệ' })
  email: string;

  @IsString({ message: 'Mật khẩu phải là chuỗi ký tự' })
  @MinLength(1, { message: 'Vui lòng nhập mật khẩu' })
  @MaxLength(128, { message: 'Mật khẩu không hợp lệ' })
  password: string;
}

export class CreateAccountAppealDto extends AccountAppealCredentialsDto {
  @Transform(trim)
  @IsString({ message: 'Nội dung khiếu nại phải là chuỗi ký tự' })
  @MinLength(20, {
    message: 'Vui lòng trình bày nội dung khiếu nại tối thiểu 20 ký tự',
  })
  @MaxLength(2000, { message: 'Nội dung khiếu nại tối đa 2000 ký tự' })
  reason: string;
}

export class AdminAccountAppealsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['ALL', ...Object.values(AccountAppealStatus)], {
    message: 'Trạng thái khiếu nại không hợp lệ',
  })
  status?: 'ALL' | AccountAppealStatus;
}

export class ApproveAccountAppealDto {
  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'Ghi chú phải là chuỗi ký tự' })
  @MaxLength(1000, { message: 'Ghi chú tối đa 1000 ký tự' })
  note?: string;
}

export class RejectAccountAppealDto {
  @Transform(trim)
  @IsString({ message: 'Lý do từ chối phải là chuỗi ký tự' })
  @MinLength(10, {
    message: 'Vui lòng nhập lý do từ chối tối thiểu 10 ký tự',
  })
  @MaxLength(1000, { message: 'Lý do từ chối tối đa 1000 ký tự' })
  note: string;
}
