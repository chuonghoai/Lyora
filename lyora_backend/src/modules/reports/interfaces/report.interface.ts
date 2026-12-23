import type { PaginationMetaDto } from '../../../common/dto/api-response.dto';
import type { PostMediaItem } from '../../posts/interfaces/post-media.interface';
import type {
  PostModerationStatus,
  PostVisibility,
} from '../../posts/enums/post.enums';
import type {
  AccountAppealStatus,
  ReportAction,
  ReportReason,
  ReportStatus,
  ReportTargetType,
} from '../enums/report.enums';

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

export interface ReportReasonCount {
  reason: ReportReason;
  count: number;
}

export interface MyReportResponse {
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

export interface AdminReportItemResponse extends MyReportResponse {
  reporter: ReportUserSummary;
  resolvedBy: ReportUserSummary | null;
}

/** Một "vụ" báo cáo = toàn bộ báo cáo cùng trạng thái nhắm vào cùng một đối tượng. */
export interface AdminReportCaseResponse {
  key: string;
  targetType: ReportTargetType;
  targetId: string;
  status: ReportStatus;
  reportCount: number;
  reasons: ReportReasonCount[];
  firstReportedAt: string;
  latestReportedAt: string;
  latestDescription: string | null;
  owner: ReportTargetUserInfo | null;
  post: ReportTargetPostInfo | null;
  /** Số vụ đã bị xử lý vi phạm trước đây của chủ sở hữu (bài viết hoặc tài khoản). */
  ownerViolationCount: number;
  resolution: {
    action: ReportAction | null;
    ownerLocked: boolean;
    note: string | null;
    resolvedAt: string | null;
    resolvedBy: ReportUserSummary | null;
  } | null;
}

export interface AdminReportCaseDetailResponse extends AdminReportCaseResponse {
  reports: AdminReportItemResponse[];
}

export interface PaginatedAdminReportCases {
  items: AdminReportCaseResponse[];
  meta: PaginationMetaDto;
}

export interface AdminReportStatisticsResponse {
  pendingPostCases: number;
  pendingUserCases: number;
  pendingReports: number;
  pendingAccountAppeals: number;
  resolvedLast7Days: number;
}

export interface AccountAppealResponse {
  id: string;
  status: AccountAppealStatus;
  reason: string;
  lockReasonSnapshot: string | null;
  lockedAtSnapshot: string | null;
  adminNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface AdminAccountAppealResponse extends AccountAppealResponse {
  user: ReportTargetUserInfo;
  resolvedBy: ReportUserSummary | null;
  /** Số vụ báo cáo đã bị xử lý vi phạm của tài khoản này (để admin cân nhắc). */
  violationCount: number;
}

export interface PaginatedAdminAccountAppeals {
  items: AdminAccountAppealResponse[];
  meta: PaginationMetaDto;
}

export interface AdminReportPendingCountResponse {
  /** Số bài viết đang chờ xử lý (mỗi bài tính một lần dù nhiều người báo cáo). */
  posts: number;
  /** Số tài khoản đang chờ xử lý. */
  users: number;
  /** Số khiếu nại tài khoản đang chờ. */
  appeals: number;
  total: number;
}

export interface ViolationWarningPostInfo {
  id: string;
  excerpt: string | null;
  /** null khi bài đã bị gỡ / xóa. */
  moderationStatus: PostModerationStatus | null;
  isAvailable: boolean;
}

export interface ViolationWarningResponse {
  id: string;
  targetType: ReportTargetType;
  action: ReportAction;
  accountLocked: boolean;
  reasons: ReportReason[];
  note: string;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
  post: ViolationWarningPostInfo | null;
}

export interface PaginatedViolationWarnings {
  items: ViolationWarningResponse[];
  meta: PaginationMetaDto;
}
