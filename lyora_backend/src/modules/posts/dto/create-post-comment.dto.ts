import { Type } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { PostMediaType } from '../enums/post.enums';
import { PostMediaItemDto } from './create-post.dto';

export class CommentMediaItemDto extends PostMediaItemDto {
  @IsIn([PostMediaType.IMAGE, PostMediaType.VIDEO], {
    message: 'Bình luận chỉ hỗ trợ đính kèm hình ảnh hoặc video',
  })
  declare type: PostMediaType;
}

export class CreatePostCommentDto {
  @IsOptional()
  @IsString({ message: 'Nội dung bình luận phải là chuỗi ký tự' })
  @MaxLength(1000, { message: 'Bình luận tối đa 1.000 ký tự' })
  content?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => CommentMediaItemDto)
  media?: CommentMediaItemDto | null;

  @IsOptional()
  @IsUUID('4', { message: 'Mã bình luận gốc không hợp lệ' })
  parentId?: string | null;
}
