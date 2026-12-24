import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import {
  AiFeatureType,
  AiUsageStatus,
} from '../../ai/enums/ai-telemetry.enums';
import type { AdminAiRange } from '../interfaces/admin-ai.interface';
import { ALLOWED_AI_RANGES } from './admin-ai-analytics-query.dto';

const ALLOWED_LOG_FEATURES = [
  'ALL',
  AiFeatureType.AI_CHAT,
  AiFeatureType.POST_MODERATION,
  AiFeatureType.POST_SUGGESTION,
  AiFeatureType.POST_TAGGING,
  AiFeatureType.FRIEND_PROFILE_TAGGING,
  AiFeatureType.MESSAGE_SUMMARY,
  AiFeatureType.HEALTH_CHECK,
  AiFeatureType.SYSTEM_HEALTH_ASSESSMENT,
] as const;

const ALLOWED_LOG_STATUSES = [
  'ALL',
  AiUsageStatus.SUCCESS,
  AiUsageStatus.STOPPED,
  AiUsageStatus.BLOCKED_SAFETY,
  AiUsageStatus.RATE_LIMITED,
  AiUsageStatus.TIMEOUT,
  AiUsageStatus.ERROR,
] as const;

export type AdminAiLogFeatureFilter = (typeof ALLOWED_LOG_FEATURES)[number];
export type AdminAiLogStatusFilter = (typeof ALLOWED_LOG_STATUSES)[number];

export class AdminAiLogsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(ALLOWED_AI_RANGES, {
    message: 'Khoảng thời gian nhật ký chỉ hỗ trợ 7d, 30d hoặc 90d',
  })
  range?: AdminAiRange = '7d';

  @IsOptional()
  @IsIn(ALLOWED_LOG_FEATURES, {
    message: 'Bộ lọc tính năng AI không hợp lệ',
  })
  feature?: AdminAiLogFeatureFilter = 'ALL';

  @IsOptional()
  @IsIn(ALLOWED_LOG_STATUSES, {
    message: 'Bộ lọc trạng thái nhật ký AI không hợp lệ',
  })
  status?: AdminAiLogStatusFilter = 'ALL';

  @IsOptional()
  @IsString()
  @MaxLength(80)
  model?: string;
}
