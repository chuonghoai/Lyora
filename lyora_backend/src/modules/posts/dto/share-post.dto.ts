import { IsEnum, IsOptional, IsString } from 'class-validator';
import { MaxCharactersByLimit } from '../../system-settings/validators/content-limit.validators';
import { PostShareMode, PostVisibility } from '../enums/post.enums';

export class SharePostDto {
  @IsOptional()
  @IsEnum(PostShareMode)
  mode?: PostShareMode;

  @IsOptional()
  @IsString()
  @MaxCharactersByLimit('postMaxCharacters', 'Nội dung chia sẻ')
  content?: string;

  @IsOptional()
  @IsEnum(PostVisibility)
  visibility?: PostVisibility;
}
