import { IsIn, IsOptional } from 'class-validator';
import { AiFeatureType } from '../../ai/enums/ai-telemetry.enums';
import type {
  AdminAiFeatureFilter,
  AdminAiRange,
} from '../interfaces/admin-ai.interface';

export const ALLOWED_AI_RANGES = ['7d', '30d', '90d'] as const;

export const ALLOWED_AI_FEATURE_FILTERS = [
  'ALL',
  AiFeatureType.AI_CHAT,
  AiFeatureType.POST_MODERATION,
  AiFeatureType.POST_SUGGESTION,
  AiFeatureType.POST_TAGGING,
  AiFeatureType.MESSAGE_SUMMARY,
] as const;

export class AdminAiAnalyticsQueryDto {
  @IsOptional()
  @IsIn(ALLOWED_AI_RANGES, {
    message: 'Khoảng thời gian thống kê chỉ hỗ trợ 7d, 30d hoặc 90d',
  })
  range?: AdminAiRange = '7d';

  @IsOptional()
  @IsIn(ALLOWED_AI_FEATURE_FILTERS, {
    message: 'Bộ lọc tính năng AI không hợp lệ',
  })
  feature?: AdminAiFeatureFilter = 'ALL';
}
