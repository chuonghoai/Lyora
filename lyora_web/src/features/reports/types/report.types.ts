import type { PaginationMeta } from '@/core';
import type {
  PostMediaItem,
  PostModerationStatus,
  PostVisibility,
} from '@/features/posts/types/post.types';

export type ReportTargetType = 'POST' | 'USER';

export type ReportReason =
  | 'SPAM'
  | 'HARASSMENT'
  | 'HATE_SPEECH'
  | 'VIOLENCE'
  | 'ADULT_CONTENT'
  | 'SCAM'
  | 'MISINFORMATION'
  | 'IMPERSONATION'
  | 'INTELLECTUAL_PROPERTY'
  | 'OTHER';

export type ReportStatus = 'PENDING' | 'RESOLVED' | 'DISMISSED';

export type ReportAction = 'NONE' | 'WARN' | 'HIDE_POST' | 'REMOVE_POST' | 'LOCK_USER';

export type ResolveReportAction = 'DISMISS' | Exclude<ReportAction, 'NONE'>;

export type AccountAppealStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface ReportReasonOption {
  value: ReportReason;
  label: string;
  description: string;
  /** Lý do chỉ phù hợp với một loại đối tượng (không khai báo = dùng cho cả hai). */
  only?: ReportTargetType;
}

export const REPORT_REASON_OPTIONS: ReportReasonOption[] = [
  { value: 'SPAM', label: 'Spam / quảng cáo', description: 'Nội dung lặp lại, quảng cáo không mong muốn' },
  { value: 'HARASSMENT', label: 'Quấy rối, bắt nạt', description: 'Lăng mạ, đe dọa hoặc nhắm vào một người' },
  { value: 'HATE_SPEECH', label: 'Ngôn từ thù ghét', description: 'Phân biệt vùng miền, tôn giáo, giới tính...' },
  { value: 'VIOLENCE', label: 'Bạo lực, nguy hiểm', description: 'Cổ xúy bạo lực, tự hại hoặc hành vi nguy hiểm' },
  { value: 'ADULT_CONTENT', label: 'Nội dung người lớn', description: 'Hình ảnh, nội dung khiêu dâm hoặc nhạy cảm' },
  { value: 'SCAM', label: 'Lừa đảo', description: 'Chiếm đoạt tài sản, mạo nhận trúng thưởng...' },
  { value: 'MISINFORMATION', label: 'Thông tin sai sự thật', description: 'Tin giả, gây hoang mang dư luận', only: 'POST' },
  { value: 'IMPERSONATION', label: 'Mạo danh', description: 'Giả mạo người khác hoặc tổ chức', only: 'USER' },
  { value: 'INTELLECTUAL_PROPERTY', label: 'Vi phạm bản quyền', description: 'Sử dụng nội dung của người khác khi chưa được phép', only: 'POST' },
  { value: 'OTHER', label: 'Lý do khác', description: 'Mô tả cụ thể vi phạm ở ô bên dưới' },
];

export const REPORT_REASON_LABELS: Record<ReportReason, string> = REPORT_REASON_OPTIONS.reduce(
  (acc, option) => ({ ...acc, [option.value]: option.label }),
  {} as Record<ReportReason, string>,
);

export const REPORT_ACTION_LABELS: Record<ReportAction, string> = {
  NONE: 'Không vi phạm',
  WARN: 'Cảnh cáo',
  HIDE_POST: 'Ẩn bài viết',
  REMOVE_POST: 'Gỡ bài viết',
  LOCK_USER: 'Khóa tài khoản',
};

export function getReportReasonOptions(targetType: ReportTargetType): ReportReasonOption[] {
  return REPORT_REASON_OPTIONS.filter((option) => !option.only || option.only === targetType);
}

export interface CreateReportPayload {
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  description?: string;
}

export interface MyReport {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  description: string | null;
  status: ReportStatus;
  action: ReportAction | null;
  ownerLocked: boolean;
  resolutionNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface ReportUserSummary {
  id: string;
  fullName: string;
  email?: string;
  avatarUrl: string | null;
}

export interface ReportTargetUserInfo extends ReportUserSummary {
  isActive: boolean;
  lockReason: string | null;
  lockedAt: string | null;
}

export interface ReportTargetPostInfo {
  id: string;
  content: string;
  media: PostMediaItem[];
  visibility: PostVisibility;
  moderationStatus: PostModerationStatus;
  moderationReason: string | null;
  isDeleted: boolean;
  isSharedPost: boolean;
  createdAt: string;
}

export interface AdminReportItem extends MyReport {
  reporter: ReportUserSummary;
  resolvedBy: ReportUserSummary | null;
}

export interface AdminReportCase {
  key: string;
  targetType: ReportTargetType;
  targetId: string;
  status: ReportStatus;
  reportCount: number;
  reasons: Array<{ reason: ReportReason; count: number }>;
  firstReportedAt: string;
  latestReportedAt: string;
  latestDescription: string | null;
  owner: ReportTargetUserInfo | null;
  post: ReportTargetPostInfo | null;
  ownerViolationCount: number;
  resolution: {
    action: ReportAction | null;
    ownerLocked: boolean;
    note: string | null;
    resolvedAt: string | null;
    resolvedBy: ReportUserSummary | null;
  } | null;
}

export interface AdminReportCaseDetail extends AdminReportCase {
  reports: AdminReportItem[];
}

export interface AdminReportsQueryParams {
  page?: number;
  limit?: number;
  status?: 'ALL' | ReportStatus;
  targetType?: 'ALL' | ReportTargetType;
  reason?: ReportReason;
  search?: string;
}

export interface PaginatedAdminReportCases {
  items: AdminReportCase[];
  meta: PaginationMeta;
}

export interface ResolveReportCasePayload {
  targetType: ReportTargetType;
  targetId: string;
  action: ResolveReportAction;
  note?: string;
  lockOwner?: boolean;
}

export interface AdminReportStatistics {
  pendingPostCases: number;
  pendingUserCases: number;
  pendingReports: number;
  pendingAccountAppeals: number;
  resolvedLast7Days: number;
}

export interface AccountAppealCredentials {
  email: string;
  password: string;
}

export interface CreateAccountAppealPayload extends AccountAppealCredentials {
  reason: string;
}

export interface AccountAppeal {
  id: string;
  status: AccountAppealStatus;
  reason: string;
  lockReasonSnapshot: string | null;
  lockedAtSnapshot: string | null;
  adminNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface AdminAccountAppeal extends AccountAppeal {
  user: ReportTargetUserInfo;
  resolvedBy: ReportUserSummary | null;
  violationCount: number;
}

export interface AdminAccountAppealsQueryParams {
  page?: number;
  limit?: number;
  status?: 'ALL' | AccountAppealStatus;
  search?: string;
}

export interface PaginatedAdminAccountAppeals {
  items: AdminAccountAppeal[];
  meta: PaginationMeta;
}

export interface AdminReportPendingCount {
  /** Số bài viết đang chờ xử lý (mỗi bài tính một lần). */
  posts: number;
  users: number;
  appeals: number;
  total: number;
}

export interface ViolationWarningPostInfo {
  id: string;
  excerpt: string | null;
  moderationStatus: PostModerationStatus | null;
  isAvailable: boolean;
}

export interface ViolationWarning {
  id: string;
  targetType: ReportTargetType;
  action: Exclude<ReportAction, 'NONE'>;
  accountLocked: boolean;
  reasons: ReportReason[];
  note: string;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
  post: ViolationWarningPostInfo | null;
}

export type ViolationWarningStatusFilter = 'ALL' | 'UNREAD';

export interface ViolationWarningsQueryParams {
  page?: number;
  limit?: number;
  status?: ViolationWarningStatusFilter;
}

export interface PaginatedViolationWarnings {
  items: ViolationWarning[];
  meta: PaginationMeta;
}

/** Nhãn hiển thị cho người vi phạm (góc nhìn của tác giả). */
export const VIOLATION_WARNING_ACTION_LABELS: Record<ViolationWarning['action'], string> = {
  WARN: 'Cảnh cáo',
  HIDE_POST: 'Bài viết bị ẩn',
  REMOVE_POST: 'Bài viết bị gỡ',
  LOCK_USER: 'Tài khoản bị khóa',
};
