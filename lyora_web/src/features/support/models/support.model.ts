import { z } from 'zod';
import type {
  SupportConversationMemberRole,
  SupportConversationStatus,
  SupportConversationType,
  SupportHistoryAction,
  SupportRequestCategory,
  SupportRequestStatus,
} from '../types/support.types';

export interface SupportCategoryOption {
  value: SupportRequestCategory;
  label: string;
  description: string;
}

// TODO: Extend support request categories when corresponding business workflows are added.
export const SUPPORT_CATEGORY_OPTIONS: readonly SupportCategoryOption[] = [
  {
    value: 'ACCOUNT_SUPPORT',
    label: 'Hỗ trợ tài khoản',
    description: 'Đăng nhập, bảo mật, xác minh thông tin hoặc trạng thái tài khoản.',
  },
  {
    value: 'CONTENT_MODERATION',
    label: 'Kiểm duyệt & nội dung',
    description: 'Thắc mắc về bài viết, bình luận, cảnh báo vi phạm hoặc khiếu nại.',
  },
  {
    value: 'TECHNICAL_ISSUE',
    label: 'Sự cố kỹ thuật',
    description: 'Lỗi hiển thị, gián đoạn kết nối hoặc tính năng không hoạt động.',
  },
  {
    value: 'GENERAL_INQUIRY',
    label: 'Câu hỏi chung',
    description: 'Hướng dẫn sử dụng nền tảng và các trao đổi hỗ trợ khác.',
  },
] as const;

export const createSupportRequestSchema = z.object({
  title: z
    .string()
    .trim()
    .min(5, 'Tiêu đề yêu cầu tối thiểu 5 ký tự')
    .max(160, 'Tiêu đề yêu cầu tối đa 160 ký tự'),
  category: z.enum(
    [
      'ACCOUNT_SUPPORT',
      'CONTENT_MODERATION',
      'TECHNICAL_ISSUE',
      'GENERAL_INQUIRY',
    ],
    {
      message: 'Vui lòng chọn loại yêu cầu hỗ trợ hợp lệ',
    },
  ),
  description: z
    .string()
    .trim()
    .min(10, 'Vui lòng mô tả chi tiết vấn đề tối thiểu 10 ký tự')
    .max(5000, 'Mô tả chi tiết tối đa 5.000 ký tự'),
});

export type CreateSupportRequestFormValues = z.infer<
  typeof createSupportRequestSchema
>;

export const createAdminGroupSchema = z.object({
  subject: z
    .string()
    .trim()
    .min(2, 'Tên nhóm hội thoại tối thiểu 2 ký tự')
    .max(120, 'Tên nhóm hội thoại tối đa 120 ký tự'),
  memberIds: z
    .array(z.string().uuid('Mã quản trị viên không hợp lệ'))
    .min(2, 'Vui lòng chọn ít nhất 2 quản trị viên khác (tổng tối thiểu 3 thành viên)')
    .max(50, 'Chỉ có thể thêm tối đa 50 quản trị viên khi tạo nhóm'),
});

export const updateAdminGroupSubjectSchema = z.object({
  subject: z
    .string()
    .trim()
    .min(2, 'Tên nhóm hội thoại tối thiểu 2 ký tự')
    .max(120, 'Tên nhóm hội thoại tối đa 120 ký tự'),
});

export const SUPPORT_CATEGORY_LABELS: Record<SupportRequestCategory, string> = {
  ACCOUNT_SUPPORT: 'Hỗ trợ tài khoản',
  CONTENT_MODERATION: 'Kiểm duyệt & nội dung',
  TECHNICAL_ISSUE: 'Sự cố kỹ thuật',
  GENERAL_INQUIRY: 'Câu hỏi chung',
};

export const SUPPORT_REQUEST_STATUS_LABELS: Record<SupportRequestStatus, string> = {
  PENDING: 'Chờ tiếp nhận',
  IN_PROGRESS: 'Đang xử lý',
  RESOLVED: 'Đã giải quyết',
  CLOSED: 'Đã đóng',
};

export const SUPPORT_CONVERSATION_TYPE_LABELS: Record<
  SupportConversationType,
  string
> = {
  SUPPORT: 'Hỗ trợ',
  ADMIN_OUTREACH: 'Liên hệ khiếu nại',
  ADMIN_DIRECT: 'Nội bộ Admin',
  ADMIN_GROUP: 'Nhóm nội bộ Admin',
};

export const SUPPORT_CONVERSATION_STATUS_LABELS: Record<
  SupportConversationStatus,
  string
> = {
  ACTIVE: 'Đang hoạt động',
  CLOSED: 'Đã đóng',
};

export const SUPPORT_MEMBER_ROLE_LABELS: Record<
  SupportConversationMemberRole,
  string
> = {
  CLIENT: 'Người dùng',
  PRIMARY_ADMIN: 'Phụ trách chính',
  ADMIN_COLLABORATOR: 'Hỗ trợ',
};

export const SUPPORT_HISTORY_ACTION_LABELS: Record<SupportHistoryAction, string> = {
  CREATED: 'Tạo yêu cầu',
  ACCEPTED: 'Tiếp nhận yêu cầu',
  ADMIN_ADDED: 'Thêm Admin hỗ trợ',
  ADMIN_REMOVED: 'Xóa Admin hỗ trợ',
  STATUS_CHANGED: 'Cập nhật trạng thái',
  OUTREACH_INITIATED: 'Khởi tạo liên hệ',
  ADMIN_DIRECT_CREATED: 'Tạo hội thoại nội bộ',
  ADMIN_GROUP_CREATED: 'Tạo nhóm quản trị',
  ADMIN_GROUP_UPDATED: 'Đổi tên nhóm quản trị',
  ADMIN_GROUP_MEMBER_LEFT: 'Rời nhóm quản trị',
  ADMIN_GROUP_OWNER_TRANSFERRED: 'Trao quyền trưởng nhóm',
  ADMIN_GROUP_DISSOLVED: 'Xóa nhóm quản trị',
  CONVERSATION_LOCKED: 'Khóa hội thoại hỗ trợ',
  CONVERSATION_UNLOCKED: 'Mở khóa hội thoại hỗ trợ',
};

export function formatSupportHistoryDetail(detail: string): string {
  return detail
    .replace(
      /^Quản trị viên\s+(Quản\s*Trị\s*Viên\b)/i,
      '$1',
    )
    .replace(/\bPENDING\b/g, SUPPORT_REQUEST_STATUS_LABELS.PENDING)
    .replace(/\bIN_PROGRESS\b/g, SUPPORT_REQUEST_STATUS_LABELS.IN_PROGRESS)
    .replace(/\bRESOLVED\b/g, SUPPORT_REQUEST_STATUS_LABELS.RESOLVED)
    .replace(/\bCLOSED\b/g, SUPPORT_REQUEST_STATUS_LABELS.CLOSED);
}

export function getSupportCategoryLabel(category: SupportRequestCategory): string {
  return SUPPORT_CATEGORY_LABELS[category] ?? category;
}

export function getSupportRequestStatusLabel(status: SupportRequestStatus): string {
  return SUPPORT_REQUEST_STATUS_LABELS[status] ?? status;
}

export function getSupportConversationTypeLabel(
  type: SupportConversationType,
): string {
  return SUPPORT_CONVERSATION_TYPE_LABELS[type] ?? type;
}

export function getSupportConversationStatusLabel(
  status: SupportConversationStatus,
): string {
  return SUPPORT_CONVERSATION_STATUS_LABELS[status] ?? status;
}

export function getSupportMemberRoleLabel(
  role: SupportConversationMemberRole,
): string {
  return SUPPORT_MEMBER_ROLE_LABELS[role] ?? role;
}

export function getSupportHistoryActionLabel(
  action: SupportHistoryAction,
): string {
  return SUPPORT_HISTORY_ACTION_LABELS[action] ?? action;
}
