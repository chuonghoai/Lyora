import { z } from 'zod';
import type {
  AdminAiRange,
  AdminAiUsageLogItem,
  AiActorRole,
  AiFeatureType,
  AiUsageStatus,
  CoreAiFeatureType,
} from '../types/admin-ai.types';

export const updateAiSettingsSchema = z.object({
  aiChatEnabled: z.boolean(),
  aiChatHistoryLimit: z
    .number({ message: 'Vui lòng nhập số nguyên hợp lệ' })
    .int('Số tin ngữ cảnh phải là số nguyên')
    .min(4, 'Tối thiểu 4 tin nhắn ngữ cảnh')
    .max(30, 'Tối đa 30 tin nhắn ngữ cảnh'),
  aiChatMaxOutputTokens: z
    .number({ message: 'Vui lòng nhập số nguyên hợp lệ' })
    .int('Giới hạn token phản hồi phải là số nguyên')
    .min(512, 'Tối thiểu 512 token')
    .max(4096, 'Tối đa 4.096 token'),
  postSuggestionEnabled: z.boolean(),
  postSuggestionDailyQuotaPerUser: z
    .number({ message: 'Vui lòng nhập số nguyên hợp lệ' })
    .int('Hạn mức gợi ý/ngày phải là số nguyên')
    .min(1, 'Tối thiểu 1 lượt/ngày')
    .max(200, 'Tối đa 200 lượt/ngày'),
  postModerationEnabled: z.boolean(),
  postModerationFailMode: z.enum(['FAIL_CLOSED', 'FAIL_OPEN']),
  postTaggingEnabled: z.boolean(),
  postTaggingBatchSize: z
    .number({ message: 'Vui lòng nhập số nguyên hợp lệ' })
    .int('Kích thước lô phải là số nguyên')
    .min(5, 'Tối thiểu 5 bài/lô')
    .max(50, 'Tối đa 50 bài/lô'),
  feedRankingEnabled: z.boolean(),
  messageSummaryEnabled: z.boolean(),
  updatedNote: z
    .string()
    .max(300, 'Ghi chú thay đổi tối đa 300 ký tự')
    .optional(),
});

export type UpdateAiSettingsFormValues = z.infer<typeof updateAiSettingsSchema>;

export const ADMIN_AI_RANGE_OPTIONS: ReadonlyArray<{
  value: AdminAiRange;
  label: string;
  windowText: string;
}> = [
  { value: '7d', label: '7 ngày', windowText: '7 ngày trước' },
  { value: '30d', label: '30 ngày', windowText: '30 ngày trước' },
  { value: '90d', label: '90 ngày', windowText: '90 ngày trước' },
];

export const AI_FEATURE_META: Record<
  CoreAiFeatureType,
  {
    label: string;
    shortLabel: string;
    description: string;
  }
> = {
  AI_CHAT: {
    label: 'Trợ lý Lyora AI',
    shortLabel: 'Trợ lý AI',
    description:
      'Hỏi đáp thời gian thực theo vai trò trong khung tin nhắn (hỗ trợ văn bản, ảnh, âm thanh và bài viết chia sẻ).',
  },
  POST_MODERATION: {
    label: 'AI Kiểm duyệt bài viết',
    shortLabel: 'Kiểm duyệt AI',
    description:
      'Đánh giá tiêu chuẩn cộng đồng tự động trước khi đăng, sửa hoặc chia sẻ bài viết lên bảng tin.',
  },
  POST_SUGGESTION: {
    label: 'AI Gợi ý nội dung',
    shortLabel: 'Gợi ý bài viết',
    description:
      'Hỗ trợ soạn 3 phương án nội dung bài viết theo giọng điệu và phương tiện đính kèm.',
  },
  POST_TAGGING: {
    label: 'AI Gắn chủ đề bài viết',
    shortLabel: 'Gắn chủ đề',
    description:
      'Phân loại chủ đề theo lô định kỳ để phục vụ hồ sơ sở thích và bảng tin đề xuất.',
  },
  MESSAGE_SUMMARY: {
    label: 'AI Tóm tắt tin nhắn',
    shortLabel: 'Tóm tắt tin nhắn',
    description:
      'Tóm tắt nội dung hội thoại 1-1 và nhóm trong 24 giờ gần nhất thành ý chính và việc cần làm.',
  },
};

export const AI_FEATURE_LABELS: Record<AiFeatureType, string> = {
  AI_CHAT: AI_FEATURE_META.AI_CHAT.label,
  POST_MODERATION: AI_FEATURE_META.POST_MODERATION.label,
  POST_SUGGESTION: AI_FEATURE_META.POST_SUGGESTION.label,
  POST_TAGGING: AI_FEATURE_META.POST_TAGGING.label,
  FRIEND_PROFILE_TAGGING: 'AI Phân tích sở thích hồ sơ',
  MESSAGE_SUMMARY: AI_FEATURE_META.MESSAGE_SUMMARY.label,
  HEALTH_CHECK: 'Kiểm tra kết nối AI',
  SYSTEM_HEALTH_ASSESSMENT: 'AI Đánh giá hệ thống',
};

export const AI_USAGE_STATUS_LABELS: Record<AiUsageStatus, string> = {
  SUCCESS: 'Thành công',
  STOPPED: 'Người dùng dừng',
  BLOCKED_SAFETY: 'Bộ lọc an toàn chặn',
  RATE_LIMITED: 'Vượt hạn mức / Quá tải',
  TIMEOUT: 'Quá thời gian chờ',
  ERROR: 'Lỗi xử lý',
};

export const AI_ERROR_CODE_LABELS: Record<string, string> = {
  DAILY_QUOTA_EXCEEDED: 'Vượt hạn mức ngày',
  RATE_LIMITED: 'Giới hạn tốc độ nhà cung cấp (429)',
  TIMEOUT: 'Hết thời gian phản hồi',
  SAFETY_BLOCKED: 'Bị bộ lọc an toàn chặn',
  INVALID_RESPONSE: 'Phản hồi JSON không hợp lệ',
  EMPTY_RESPONSE: 'Phản hồi rỗng từ mô hình',
  MEDIA_UNSUPPORTED_ON_FALLBACK: 'Model dự phòng không hỗ trợ âm thanh',
  NOT_CONFIGURED: 'Chưa cấu hình API Key',
  UPSTREAM_ERROR: 'Lỗi kết nối nhà cung cấp AI',
};

export const AI_ACTOR_ROLE_LABELS: Record<AiActorRole, string> = {
  CLIENT: 'Thành viên',
  ADMIN: 'Quản trị viên',
  SYSTEM: 'Hệ thống',
};

export const AI_MODERATION_CATEGORY_LABELS: Record<string, string> = {
  HATE_SPEECH: 'Ngôn từ thù ghét',
  HARASSMENT: 'Quấy rối & xúc phạm',
  VIOLENCE: 'Bạo lực & nguy hại',
  ADULT_CONTENT: 'Nội dung nhạy cảm 18+',
  SPAM_COMMERCIAL: 'Quảng cáo & spam thương mại',
  SCAM_MISINFO: 'Lừa đảo & tin giả',
  PRIVACY_DOXXING: 'Lộ thông tin cá nhân',
  SAFETY_POLICY: 'Bộ lọc an toàn nghiêm ngặt',
  AI_UNAVAILABLE: 'AI tạm gián đoạn (Fallback)',
  OTHER: 'Vi phạm tiêu chuẩn khác',
};

export const AI_SUGGESTION_TONE_LABELS: Record<string, string> = {
  FRIENDLY: 'Thân thiện',
  FUNNY: 'Hài hước',
  PROFESSIONAL: 'Chuyên nghiệp',
  INSPIRING: 'Truyền cảm hứng',
  CONCISE: 'Ngắn gọn',
};

export const AI_CHAT_MESSAGE_TYPE_LABELS: Record<
  'TEXT' | 'IMAGE' | 'AUDIO' | 'POST',
  string
> = {
  TEXT: 'Văn bản',
  IMAGE: 'Hình ảnh',
  AUDIO: 'Tin nhắn thoại',
  POST: 'Bài viết chia sẻ',
};

export const AI_CHAT_STATUS_LABELS: Record<
  'COMPLETED' | 'STOPPED' | 'ERROR',
  string
> = {
  COMPLETED: 'Hoàn tất',
  STOPPED: 'Người dùng dừng',
  ERROR: 'Lỗi phản hồi',
};

export const AI_POST_TOPIC_LABELS: Record<string, string> = {
  STUDY: 'Học tập & kiến thức',
  TECH: 'Công nghệ & lập trình',
  GAMING: 'Game & esports',
  MUSIC: 'Âm nhạc',
  MOVIES: 'Phim ảnh & anime',
  SPORTS: 'Thể thao & tập luyện',
  FOOD: 'Ẩm thực & quán xá',
  TRAVEL: 'Du lịch & khám phá',
  FASHION: 'Thời trang & làm đẹp',
  PETS: 'Thú cưng & động vật',
  FEELINGS: 'Tâm sự & cảm xúc',
  HUMOR: 'Hài hước & meme',
  NEWS: 'Tin tức & xã hội',
  CAREER: 'Việc làm & sự nghiệp',
  FINANCE: 'Tài chính & kinh doanh',
  HEALTH: 'Sức khỏe & tinh thần',
  FAMILY: 'Gia đình & bạn bè',
  ART: 'Nghệ thuật & sáng tạo',
  BOOKS: 'Sách & văn học',
  EVENTS: 'Sự kiện & lễ hội',
};

export function getAiFeatureLabel(feature: AiFeatureType): string {
  return AI_FEATURE_LABELS[feature] ?? feature;
}

export function getAiUsageStatusLabel(status: AiUsageStatus): string {
  return AI_USAGE_STATUS_LABELS[status] ?? status;
}

export function getAiErrorCodeLabel(errorCode: string | null): string {
  if (!errorCode) return '—';
  return AI_ERROR_CODE_LABELS[errorCode] ?? errorCode;
}

export function getAiTopicLabel(topicKey: string): string {
  return AI_POST_TOPIC_LABELS[topicKey] ?? topicKey;
}

export function getAiCategoryLabel(category: string): string {
  return AI_MODERATION_CATEGORY_LABELS[category] ?? category;
}

export function getAiToneLabel(tone: string): string {
  return AI_SUGGESTION_TONE_LABELS[tone] ?? tone;
}

export function formatAiLatency(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—';
  if (ms >= 1000) {
    return `${(ms / 1000).toLocaleString('vi-VN', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })} s`;
  }
  return `${Math.round(ms).toLocaleString('vi-VN')} ms`;
}

export function formatShortViDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
}

const AI_ACTIVITY_DONE_TEXT: Record<AiFeatureType, string> = {
  AI_CHAT: 'Trả lời câu hỏi trong khung chat Lyora AI',
  POST_MODERATION: 'Kiểm duyệt bài viết: đạt tiêu chuẩn',
  POST_SUGGESTION: 'Gợi ý nội dung bài viết',
  POST_TAGGING: 'Gắn chủ đề cho bài viết',
  FRIEND_PROFILE_TAGGING: 'Phân tích sở thích hồ sơ để gợi ý kết bạn',
  MESSAGE_SUMMARY: 'Tóm tắt tin nhắn trong hội thoại',
  HEALTH_CHECK: 'Kiểm tra kết nối AI',
  SYSTEM_HEALTH_ASSESSMENT: 'Đánh giá tình trạng hệ thống',
};

/** Mô tả ngắn việc AI đã làm trong một bản ghi nhật ký. */
export function describeAiActivity(
  item: Pick<AdminAiUsageLogItem, 'feature' | 'status' | 'metadata'>,
): string {
  const meta = item.metadata ?? {};
  if (item.feature === 'POST_MODERATION') {
    if (meta.isTechnicalFallback === true) {
      return meta.allowed === true
        ? 'Kiểm duyệt gián đoạn, bài viết được cho qua'
        : 'Kiểm duyệt gián đoạn, bài viết tạm bị giữ lại';
    }
    if (meta.allowed === false) {
      const category = Array.isArray(meta.categories)
        ? meta.categories[0]
        : undefined;
      return typeof category === 'string'
        ? `Chặn bài viết: ${getAiCategoryLabel(category)}`
        : 'Chặn bài viết vi phạm';
    }
  }
  const text = AI_ACTIVITY_DONE_TEXT[item.feature] ?? item.feature;
  return item.status === 'SUCCESS' ? text : `${text} (chưa hoàn tất)`;
}
