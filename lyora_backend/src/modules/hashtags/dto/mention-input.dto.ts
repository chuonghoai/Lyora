import {
  IsInt,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class MentionInputDto {
  @IsUUID('4', { message: 'Mã người được nhắc đến không hợp lệ' })
  userId: string;

  @IsString({ message: 'Tên người được nhắc đến phải là chuỗi ký tự' })
  @MinLength(1, { message: 'Tên người được nhắc đến không được để trống' })
  @MaxLength(150, { message: 'Tên người được nhắc đến tối đa 150 ký tự' })
  displayName: string;

  @IsInt({ message: 'Vị trí nhắc đến phải là số nguyên' })
  @Min(0, { message: 'Vị trí nhắc đến không được âm' })
  offset: number;

  @IsInt({ message: 'Độ dài thẻ nhắc đến phải là số nguyên' })
  @Min(2, { message: 'Độ dài thẻ nhắc đến tối thiểu 2 ký tự' })
  length: number;
}
