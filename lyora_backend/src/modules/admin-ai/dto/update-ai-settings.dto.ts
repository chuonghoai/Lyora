import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { PostModerationFailMode } from '../../ai/enums/ai-telemetry.enums';

export class UpdateAiSettingsDto {
  @IsOptional()
  @IsBoolean({ message: 'Trạng thái bật/tắt Trợ lý Lyora AI phải là boolean' })
  aiChatEnabled?: boolean;

  @IsOptional()
  @IsInt({ message: 'Số tin ngữ cảnh Trợ lý AI phải là số nguyên' })
  @Min(4, { message: 'Số tin ngữ cảnh Trợ lý AI tối thiểu là 4' })
  @Max(30, { message: 'Số tin ngữ cảnh Trợ lý AI tối đa là 30' })
  aiChatHistoryLimit?: number;

  @IsOptional()
  @IsInt({ message: 'Giới hạn token phản hồi Trợ lý AI phải là số nguyên' })
  @Min(512, { message: 'Giới hạn token phản hồi Trợ lý AI tối thiểu là 512' })
  @Max(4096, { message: 'Giới hạn token phản hồi Trợ lý AI tối đa là 4096' })
  aiChatMaxOutputTokens?: number;

  @IsOptional()
  @IsBoolean({
    message: 'Trạng thái bật/tắt AI Gợi ý nội dung phải là boolean',
  })
  postSuggestionEnabled?: boolean;

  @IsOptional()
  @IsInt({ message: 'Hạn mức lượt gợi ý bài viết/ngày phải là số nguyên' })
  @Min(1, { message: 'Hạn mức lượt gợi ý bài viết/ngày tối thiểu là 1' })
  @Max(200, { message: 'Hạn mức lượt gợi ý bài viết/ngày tối đa là 200' })
  postSuggestionDailyQuotaPerUser?: number;

  @IsOptional()
  @IsBoolean({
    message: 'Trạng thái bật/tắt AI Kiểm duyệt bài viết phải là boolean',
  })
  postModerationEnabled?: boolean;

  @IsOptional()
  @IsIn(['FAIL_CLOSED', 'FAIL_OPEN'], {
    message:
      'Chế độ xử lý khi AI kiểm duyệt gián đoạn chỉ chấp nhận FAIL_CLOSED hoặc FAIL_OPEN',
  })
  postModerationFailMode?: PostModerationFailMode;

  @IsOptional()
  @IsBoolean({
    message: 'Trạng thái bật/tắt Job AI gắn chủ đề phải là boolean',
  })
  postTaggingEnabled?: boolean;

  @IsOptional()
  @IsInt({ message: 'Kích thước lô gắn chủ đề phải là số nguyên' })
  @Min(5, { message: 'Kích thước lô gắn chủ đề tối thiểu là 5 bài' })
  @Max(50, { message: 'Kích thước lô gắn chủ đề tối đa là 50 bài' })
  postTaggingBatchSize?: number;

  @IsOptional()
  @IsBoolean({
    message: 'Trạng thái bật/tắt Bảng tin đề xuất phải là boolean',
  })
  feedRankingEnabled?: boolean;

  @IsOptional()
  @IsBoolean({
    message: 'Trạng thái bật/tắt AI Tóm tắt tin nhắn phải là boolean',
  })
  messageSummaryEnabled?: boolean;

  @IsOptional()
  @IsString({ message: 'Ghi chú cập nhật cấu hình phải là chuỗi văn bản' })
  @MaxLength(300, { message: 'Ghi chú cập nhật cấu hình tối đa 300 ký tự' })
  updatedNote?: string;
}
