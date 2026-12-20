import { Type } from 'class-transformer';
import { IsBoolean, IsNumber, IsOptional, Max, Min } from 'class-validator';

export class UpdateNearbyLocationDto {
  @Type(() => Number)
  @IsNumber({}, { message: 'Vĩ độ không hợp lệ' })
  @Min(-90, { message: 'Vĩ độ phải nằm trong khoảng -90 đến 90' })
  @Max(90, { message: 'Vĩ độ phải nằm trong khoảng -90 đến 90' })
  latitude: number;

  @Type(() => Number)
  @IsNumber({}, { message: 'Kinh độ không hợp lệ' })
  @Min(-180, { message: 'Kinh độ phải nằm trong khoảng -180 đến 180' })
  @Max(180, { message: 'Kinh độ phải nằm trong khoảng -180 đến 180' })
  longitude: number;

  @IsOptional()
  @IsBoolean({ message: 'Trạng thái khám phá quanh đây phải là boolean' })
  enabled?: boolean = true;
}
