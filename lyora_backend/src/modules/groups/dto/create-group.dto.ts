import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { GroupJoinPolicy, GroupPrivacy } from '../enums/group.enums';

const TRUSTED_MEDIA_URL_PATTERN =
  /^https:\/\/res\.cloudinary\.com\/[\w\-./%]+$/;

export class GroupJoinQuestionDto {
  @IsOptional()
  @IsString({ message: 'Mã câu hỏi phải là chuỗi ký tự' })
  @MaxLength(64, { message: 'Mã câu hỏi tối đa 64 ký tự' })
  id?: string;

  @IsString({ message: 'Nội dung câu hỏi phải là chuỗi ký tự' })
  @MinLength(3, { message: 'Câu hỏi tối thiểu 3 ký tự' })
  @MaxLength(240, { message: 'Câu hỏi tối đa 240 ký tự' })
  question: string;

  @IsOptional()
  @IsBoolean({ message: 'Trạng thái bắt buộc phải là giá trị đúng/sai' })
  required?: boolean;
}

export class GroupRuleDto {
  @IsOptional()
  @IsString({ message: 'Mã nội quy phải là chuỗi ký tự' })
  @MaxLength(64, { message: 'Mã nội quy tối đa 64 ký tự' })
  id?: string;

  @IsString({ message: 'Tiêu đề nội quy phải là chuỗi ký tự' })
  @MinLength(2, { message: 'Tiêu đề nội quy tối thiểu 2 ký tự' })
  @MaxLength(120, { message: 'Tiêu đề nội quy tối đa 120 ký tự' })
  title: string;

  @IsOptional()
  @IsString({ message: 'Mô tả nội quy phải là chuỗi ký tự' })
  @MaxLength(400, { message: 'Mô tả nội quy tối đa 400 ký tự' })
  description?: string;
}

export class CreateGroupDto {
  @IsString({ message: 'Tên hội nhóm phải là chuỗi ký tự' })
  @MinLength(3, { message: 'Tên hội nhóm tối thiểu 3 ký tự' })
  @MaxLength(120, { message: 'Tên hội nhóm tối đa 120 ký tự' })
  name: string;

  @IsOptional()
  @IsString({ message: 'Mô tả hội nhóm phải là chuỗi ký tự' })
  @MaxLength(1000, { message: 'Mô tả hội nhóm tối đa 1.000 ký tự' })
  description?: string;

  @IsOptional()
  @IsString({ message: 'Ảnh đại diện nhóm phải là chuỗi ký tự' })
  @MaxLength(500, { message: 'Đường dẫn ảnh đại diện tối đa 500 ký tự' })
  @Matches(TRUSTED_MEDIA_URL_PATTERN, {
    message: 'Đường dẫn ảnh đại diện nhóm không hợp lệ',
  })
  avatarUrl?: string | null;

  @IsOptional()
  @IsString({ message: 'Ảnh bìa nhóm phải là chuỗi ký tự' })
  @MaxLength(500, { message: 'Đường dẫn ảnh bìa tối đa 500 ký tự' })
  @Matches(TRUSTED_MEDIA_URL_PATTERN, {
    message: 'Đường dẫn ảnh bìa nhóm không hợp lệ',
  })
  coverUrl?: string | null;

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

  @IsOptional()
  @IsArray({ message: 'Danh sách nội quy phải là mảng' })
  @ArrayMaxSize(5, { message: 'Tối đa 5 mục nội quy nhóm' })
  @ValidateNested({ each: true })
  @Type(() => GroupRuleDto)
  rules?: GroupRuleDto[];
}
