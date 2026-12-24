import {
  IsBoolean,
  IsInt,
  IsOptional,
  Max,
  Min,
  type ValidationArguments,
} from 'class-validator';
import { CONTENT_LIMIT_RULES } from '../utils/content-limits.util';

const minMessage = (label: string) => (args: ValidationArguments) =>
  `${label} tối thiểu là ${args.constraints[0]}`;
const maxMessage = (label: string) => (args: ValidationArguments) =>
  `${label} tối đa là ${args.constraints[0]}`;

export class UpdateContentLimitsDto {
  @IsOptional()
  @IsBoolean({ message: 'Trạng thái không giới hạn phải là boolean' })
  isUnlimited?: boolean;

  @IsOptional()
  @IsInt({ message: 'Số tệp mỗi bài viết phải là số nguyên' })
  @Min(CONTENT_LIMIT_RULES.postMaxFiles.min, {
    message: minMessage('Số tệp mỗi bài viết'),
  })
  @Max(CONTENT_LIMIT_RULES.postMaxFiles.max, {
    message: maxMessage('Số tệp mỗi bài viết'),
  })
  postMaxFiles?: number;

  @IsOptional()
  @IsInt({ message: 'Dung lượng mỗi tệp của bài viết phải là số nguyên' })
  @Min(CONTENT_LIMIT_RULES.postMaxFileSizeMb.min, {
    message: minMessage('Dung lượng mỗi tệp của bài viết'),
  })
  @Max(CONTENT_LIMIT_RULES.postMaxFileSizeMb.max, {
    message: maxMessage('Dung lượng mỗi tệp của bài viết'),
  })
  postMaxFileSizeMb?: number;

  @IsOptional()
  @IsInt({ message: 'Số tệp mỗi tin nhắn phải là số nguyên' })
  @Min(CONTENT_LIMIT_RULES.messageMaxFiles.min, {
    message: minMessage('Số tệp mỗi tin nhắn'),
  })
  @Max(CONTENT_LIMIT_RULES.messageMaxFiles.max, {
    message: maxMessage('Số tệp mỗi tin nhắn'),
  })
  messageMaxFiles?: number;

  @IsOptional()
  @IsInt({ message: 'Dung lượng mỗi tệp của tin nhắn phải là số nguyên' })
  @Min(CONTENT_LIMIT_RULES.messageMaxFileSizeMb.min, {
    message: minMessage('Dung lượng mỗi tệp của tin nhắn'),
  })
  @Max(CONTENT_LIMIT_RULES.messageMaxFileSizeMb.max, {
    message: maxMessage('Dung lượng mỗi tệp của tin nhắn'),
  })
  messageMaxFileSizeMb?: number;

  @IsOptional()
  @IsInt({ message: 'Dung lượng ảnh hồ sơ phải là số nguyên' })
  @Min(CONTENT_LIMIT_RULES.profileImageMaxSizeMb.min, {
    message: minMessage('Dung lượng ảnh hồ sơ'),
  })
  @Max(CONTENT_LIMIT_RULES.profileImageMaxSizeMb.max, {
    message: maxMessage('Dung lượng ảnh hồ sơ'),
  })
  profileImageMaxSizeMb?: number;

  @IsOptional()
  @IsInt({ message: 'Dung lượng ảnh hội nhóm phải là số nguyên' })
  @Min(CONTENT_LIMIT_RULES.groupImageMaxSizeMb.min, {
    message: minMessage('Dung lượng ảnh hội nhóm'),
  })
  @Max(CONTENT_LIMIT_RULES.groupImageMaxSizeMb.max, {
    message: maxMessage('Dung lượng ảnh hội nhóm'),
  })
  groupImageMaxSizeMb?: number;

  @IsOptional()
  @IsInt({ message: 'Số ký tự mỗi bài viết phải là số nguyên' })
  @Min(CONTENT_LIMIT_RULES.postMaxCharacters.min, {
    message: minMessage('Số ký tự mỗi bài viết'),
  })
  @Max(CONTENT_LIMIT_RULES.postMaxCharacters.max, {
    message: maxMessage('Số ký tự mỗi bài viết'),
  })
  postMaxCharacters?: number;

  @IsOptional()
  @IsInt({ message: 'Số ký tự mỗi bình luận phải là số nguyên' })
  @Min(CONTENT_LIMIT_RULES.commentMaxCharacters.min, {
    message: minMessage('Số ký tự mỗi bình luận'),
  })
  @Max(CONTENT_LIMIT_RULES.commentMaxCharacters.max, {
    message: maxMessage('Số ký tự mỗi bình luận'),
  })
  commentMaxCharacters?: number;

  @IsOptional()
  @IsInt({ message: 'Số ký tự mỗi tin nhắn phải là số nguyên' })
  @Min(CONTENT_LIMIT_RULES.messageMaxCharacters.min, {
    message: minMessage('Số ký tự mỗi tin nhắn'),
  })
  @Max(CONTENT_LIMIT_RULES.messageMaxCharacters.max, {
    message: maxMessage('Số ký tự mỗi tin nhắn'),
  })
  messageMaxCharacters?: number;
}
