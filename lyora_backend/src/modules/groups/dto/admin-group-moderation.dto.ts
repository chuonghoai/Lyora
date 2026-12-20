import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { GroupJoinPolicy, GroupPrivacy } from '../enums/group.enums';
import { GroupJoinQuestionDto } from './create-group.dto';

export class AdminGroupReasonDto {
  @IsString({ message: 'Lý do phải là chuỗi ký tự' })
  @MinLength(5, { message: 'Vui lòng nhập lý do tối thiểu 5 ký tự' })
  @MaxLength(500, { message: 'Lý do tối đa 500 ký tự' })
  reason: string;
}

export class AdminUpdateGroupSettingsDto {
  @IsOptional()
  @IsEnum(GroupPrivacy, { message: 'Quyền riêng tư nhóm không hợp lệ' })
  privacy?: GroupPrivacy;

  @IsOptional()
  @IsEnum(GroupJoinPolicy, { message: 'Chế độ gia nhập nhóm không hợp lệ' })
  joinPolicy?: GroupJoinPolicy;

  @IsOptional()
  @IsBoolean({ message: 'Cấu hình kiểm duyệt bài viết không hợp lệ' })
  requirePostApproval?: boolean;

  @IsOptional()
  @IsArray({ message: 'Danh sách câu hỏi xét duyệt phải là mảng' })
  @ArrayMaxSize(3, { message: 'Tối đa 3 câu hỏi xét duyệt thành viên' })
  @ValidateNested({ each: true })
  @Type(() => GroupJoinQuestionDto)
  joinQuestions?: GroupJoinQuestionDto[];
}
