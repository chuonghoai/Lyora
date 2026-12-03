import { IsEnum, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import {
  SupportConversationStatus,
  SupportConversationType,
} from '../enums/support.enums';

export class SupportConversationsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(SupportConversationType, {
    message: 'Loại hội thoại hỗ trợ không hợp lệ',
  })
  type?: SupportConversationType;

  @IsOptional()
  @IsEnum(SupportConversationStatus, {
    message: 'Trạng thái hội thoại hỗ trợ không hợp lệ',
  })
  status?: SupportConversationStatus;
}
