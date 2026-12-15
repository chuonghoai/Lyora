import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class JoinGroupAnswerItemDto {
  @IsString({ message: 'Mã câu hỏi không hợp lệ' })
  @MaxLength(64, { message: 'Mã câu hỏi tối đa 64 ký tự' })
  questionId: string;

  @IsString({ message: 'Câu trả lời phải là chuỗi ký tự' })
  @MaxLength(500, { message: 'Câu trả lời tối đa 500 ký tự' })
  answer: string;
}

export class JoinGroupDto {
  @IsOptional()
  @IsArray({ message: 'Danh sách câu trả lời phải là mảng' })
  @ArrayMaxSize(3, { message: 'Tối đa 3 câu trả lời xét duyệt' })
  @ValidateNested({ each: true })
  @Type(() => JoinGroupAnswerItemDto)
  answers?: JoinGroupAnswerItemDto[];
}
