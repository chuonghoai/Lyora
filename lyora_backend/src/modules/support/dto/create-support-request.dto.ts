import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { SupportRequestCategory } from '../enums/support.enums';

export class SupportRequestAttachmentDto {
  @IsString()
  @MaxLength(255)
  id: string;

  @IsIn(['IMAGE', 'VIDEO'], {
    message: 'Định dạng đính kèm chỉ hỗ trợ ảnh hoặc video',
  })
  type: 'IMAGE' | 'VIDEO';

  @IsUrl(
    { protocols: ['http', 'https'], require_protocol: true },
    { message: 'Đường dẫn tệp đính kèm không hợp lệ' },
  )
  @MaxLength(1000)
  url: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  fileName?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  mimeType?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  size?: number | null;
}

export class CreateSupportRequestDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: 'Tiêu đề yêu cầu hỗ trợ phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Vui lòng nhập tiêu đề yêu cầu hỗ trợ' })
  @MaxLength(160, {
    message: 'Tiêu đề yêu cầu hỗ trợ không được vượt quá 160 ký tự',
  })
  title: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: 'Mô tả chi tiết phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Vui lòng nhập mô tả chi tiết vấn đề cần hỗ trợ' })
  @MaxLength(5000, {
    message: 'Mô tả chi tiết không được vượt quá 5000 ký tự',
  })
  description: string;

  @IsEnum(SupportRequestCategory, {
    message: 'Danh mục yêu cầu hỗ trợ không hợp lệ',
  })
  category: SupportRequestCategory;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SupportRequestAttachmentDto)
  attachments?: SupportRequestAttachmentDto[];
}
