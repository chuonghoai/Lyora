import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

export type MyActivityType = 'reacted' | 'commented' | 'shared';

export class MyActivityQueryDto {
  @IsIn(['reacted', 'commented', 'shared'], {
    message: 'Loại hoạt động phải là reacted, commented hoặc shared',
  })
  type: MyActivityType;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Số trang phải là số nguyên' })
  @Min(1, { message: 'Số trang tối thiểu là 1' })
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Số lượng mỗi trang phải là số nguyên' })
  @Min(1, { message: 'Số lượng mỗi trang tối thiểu là 1' })
  @Max(50, { message: 'Số lượng mỗi trang tối đa là 50' })
  limit: number = 15;
}
