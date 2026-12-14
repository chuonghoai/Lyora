import { IsIn, IsOptional } from 'class-validator';
import type {
  AdminAiFeatureFilter,
  AdminAiRange,
} from '../interfaces/admin-ai.interface';
import {
  ALLOWED_AI_FEATURE_FILTERS,
  ALLOWED_AI_RANGES,
} from './admin-ai-analytics-query.dto';

export type AdminAiExportType = 'summary' | 'logs';

export class AdminAiReportExportQueryDto {
  @IsOptional()
  @IsIn(ALLOWED_AI_RANGES, {
    message: 'Khoảng thời gian xuất báo cáo chỉ hỗ trợ 7d, 30d hoặc 90d',
  })
  range?: AdminAiRange = '7d';

  @IsOptional()
  @IsIn(ALLOWED_AI_FEATURE_FILTERS, {
    message: 'Bộ lọc tính năng AI không hợp lệ',
  })
  feature?: AdminAiFeatureFilter = 'ALL';

  @IsOptional()
  @IsIn(['summary', 'logs'], {
    message: 'Loại báo cáo xuất chỉ hỗ trợ summary hoặc logs',
  })
  type?: AdminAiExportType = 'summary';
}
