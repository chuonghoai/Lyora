import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { PostShareMode, PostVisibility } from '../enums/post.enums';

export class SharePostDto {
  @IsOptional()
  @IsEnum(PostShareMode)
  mode?: PostShareMode;

  @IsOptional()
  @IsString()
  @MaxLength(5000, { message: 'Nội dung chia sẻ tối đa 5.000 ký tự' })
  content?: string;

  @IsOptional()
  @IsEnum(PostVisibility)
  visibility?: PostVisibility;
}
