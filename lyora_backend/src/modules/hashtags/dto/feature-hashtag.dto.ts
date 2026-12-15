import { IsBoolean } from 'class-validator';

export class FeatureHashtagDto {
  @IsBoolean({ message: 'Trạng thái ghim nổi bật không hợp lệ' })
  isFeatured: boolean;
}
