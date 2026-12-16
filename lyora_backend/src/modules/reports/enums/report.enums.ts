/** Đối tượng bị báo cáo: một bài viết hoặc một tài khoản. */
export enum ReportTargetType {
  POST = 'POST',
  USER = 'USER',
}

/** Nhóm lý do báo cáo (người dùng chọn 1, có thể ghi thêm mô tả). */
export enum ReportReason {
  SPAM = 'SPAM',
  HARASSMENT = 'HARASSMENT',
  HATE_SPEECH = 'HATE_SPEECH',
  VIOLENCE = 'VIOLENCE',
  ADULT_CONTENT = 'ADULT_CONTENT',
  SCAM = 'SCAM',
  MISINFORMATION = 'MISINFORMATION',
  IMPERSONATION = 'IMPERSONATION',
  INTELLECTUAL_PROPERTY = 'INTELLECTUAL_PROPERTY',
  OTHER = 'OTHER',
}

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  [ReportReason.SPAM]: 'Spam / quảng cáo',
  [ReportReason.HARASSMENT]: 'Quấy rối, bắt nạt',
  [ReportReason.HATE_SPEECH]: 'Ngôn từ thù ghét',
  [ReportReason.VIOLENCE]: 'Bạo lực, nguy hiểm',
  [ReportReason.ADULT_CONTENT]: 'Nội dung người lớn',
  [ReportReason.SCAM]: 'Lừa đảo',
  [ReportReason.MISINFORMATION]: 'Thông tin sai sự thật',
  [ReportReason.IMPERSONATION]: 'Mạo danh',
  [ReportReason.INTELLECTUAL_PROPERTY]: 'Vi phạm bản quyền',
  [ReportReason.OTHER]: 'Lý do khác',
};

export enum ReportStatus {
  PENDING = 'PENDING',
  RESOLVED = 'RESOLVED',
  DISMISSED = 'DISMISSED',
}

/** Hình thức xử lý admin áp dụng cho một vụ báo cáo. */
export enum ReportAction {
  NONE = 'NONE',
  WARN = 'WARN',
  HIDE_POST = 'HIDE_POST',
  REMOVE_POST = 'REMOVE_POST',
  LOCK_USER = 'LOCK_USER',
}

export enum AccountAppealStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}
