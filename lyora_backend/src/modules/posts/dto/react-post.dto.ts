import { IsEnum, IsIn, IsOptional, ValidateIf } from 'class-validator';
import { PostReactionType } from '../enums/post.enums';

export class ReactPostDto {
  @ValidateIf((_, value) => value !== null)
  @IsEnum(PostReactionType, { message: 'Loại cảm xúc không hợp lệ' })
  reactionType: PostReactionType | null;

  @IsOptional()
  @IsIn(['toggle', 'set'], {
    message: 'Chế độ cập nhật cảm xúc không hợp lệ',
  })
  mode?: 'toggle' | 'set';
}
