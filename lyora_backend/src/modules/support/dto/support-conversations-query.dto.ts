import { IsEnum, IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import {
  SupportConversationStatus,
  SupportConversationType,
} from '../enums/support.enums';

export class SupportConversationsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['CLIENT', 'ADMIN'], {
    message: 'Nhóm đối tượng hội thoại không hợp lệ',
  })
  audience?: 'CLIENT' | 'ADMIN';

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
