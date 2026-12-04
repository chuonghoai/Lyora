import React from 'react';
import { AppImage, formatDateTime } from '@/core';
import {
  formatSupportHistoryDetail,
  getSupportConversationStatusLabel,
  getSupportConversationTypeLabel,
  getSupportHistoryActionLabel,
  getSupportMemberRoleLabel,
  getSupportRequestStatusLabel,
  type SupportConversationMember,
  type SupportConversationMemberRole,
  type SupportConversationStatus,
  type SupportConversationType,
  type SupportHistoryItem,
  type SupportRequestStatus,
  type SupportUserSummary,
} from '@/features/support';
import {
  HistoryIcon,
  SupportHeadsetIcon,
  UserMinusIcon,
  UsersIcon,
} from '../components/AdminIcons';

export const SupportUserAvatar: React.FC<{
  user: SupportUserSummary | null;
  fallbackLabel?: string;
  sizeClassName?: string;
}> = ({ user, fallbackLabel = 'U', sizeClassName = 'h-9 w-9' }) => {
  const displayName = user?.fullName?.trim() || fallbackLabel;
  const initial = displayName.charAt(0).toUpperCase() || 'U';

  return (
    <div className="relative shrink-0">
      {user?.avatarUrl ? (
        <AppImage
          src={user.avatarUrl}
          alt={displayName}
          rounded
          className={`${sizeClassName} border border-border`}
        />
      ) : (
        <span
          aria-hidden="true"
          className={`grid ${sizeClassName} place-items-center rounded-full border border-secondary-strong bg-secondary text-xs font-semibold text-primary-active`}
        >
          {initial}
        </span>
      )}
      {user?.isOnline && (
        <span
          title="Đang trực tuyến"
          aria-label="Đang trực tuyến"
          className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-success ring-2 ring-card"
        />
      )}
    </div>
  );
};

export const SupportRequestStatusBadge: React.FC<{
  status: SupportRequestStatus;
}> = ({ status }) => {
  const styleMap: Record<SupportRequestStatus, string> = {
    PENDING: 'border-warning/35 bg-warning/10 text-warning',
    IN_PROGRESS: 'border-info/35 bg-info/10 text-info',
    RESOLVED: 'border-success/35 bg-success/10 text-success',
    CLOSED: 'border-border bg-background text-muted',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${styleMap[status]}`}
    >
      {getSupportRequestStatusLabel(status)}
    </span>
  );
};

export const SupportConversationStatusBadge: React.FC<{
  status: SupportConversationStatus;
}> = ({ status }) => {
  const styleClass =
    status === 'ACTIVE'
      ? 'border-success/35 bg-success/10 text-success'
      : 'border-border bg-background text-muted';

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${styleClass}`}
    >
      {getSupportConversationStatusLabel(status)}
    </span>
  );
};

export const SupportConversationTypeBadge: React.FC<{
  type: SupportConversationType;
}> = ({ type }) => {
  const styleMap: Record<SupportConversationType, string> = {
    SUPPORT: 'border-secondary-strong bg-secondary text-primary-active',
    ADMIN_OUTREACH: 'border-warning/35 bg-warning/10 text-warning',
    ADMIN_DIRECT: 'border-info/35 bg-info/10 text-info',
    ADMIN_GROUP: 'border-primary/35 bg-secondary text-primary-active',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${styleMap[type]}`}
    >
      {getSupportConversationTypeLabel(type)}
    </span>
  );
};

const MEMBER_ROLE_BADGE_STYLES: Record<SupportConversationMemberRole, string> = {
  PRIMARY_ADMIN: 'border-secondary-strong bg-secondary text-primary-active',
  ADMIN_COLLABORATOR: 'border-info/35 bg-info/10 text-info',
  CLIENT: 'border-border bg-card text-muted',
};

export const SupportMembersSection: React.FC<{
  members: SupportConversationMember[];
  title?: string;
  emptyText?: string;
  canRemoveCollaborator?: boolean;
  isRemoving?: boolean;
  removingUserId?: string | null;
  onRemoveCollaborator?: (member: SupportConversationMember) => void;
}> = ({
  members,
  title = 'Thành viên tham gia',
  emptyText = 'Chưa có thành viên hội thoại.',
  canRemoveCollaborator = false,
  isRemoving = false,
  removingUserId = null,
  onRemoveCollaborator,
}) => {
  const activeMembers = members.filter((member) => member.isActive);

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
          <UsersIcon className="w-3.5 h-3.5" />
          <span>{title}</span>
        </h3>
        <span className="text-xs text-muted tabular-nums">
          {activeMembers.length} thành viên
        </span>
      </div>

      {activeMembers.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-background/40 px-3.5 py-3 text-xs text-muted">
          {emptyText}
        </p>
      ) : (
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {activeMembers.map((member) => {
            const showRemoveAction =
              canRemoveCollaborator &&
              member.memberRole === 'ADMIN_COLLABORATOR' &&
              Boolean(onRemoveCollaborator);
            const isRemovingThis = isRemoving && removingUserId === member.userId;

            return (
              <li
                key={member.id}
                className="flex items-center justify-between gap-2.5 rounded-xl border border-border bg-background/40 p-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <SupportUserAvatar
                    user={member.user}
                    fallbackLabel={getSupportMemberRoleLabel(member.memberRole)}
                    sizeClassName="h-8 w-8"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">
                      {member.user?.fullName || 'Tài khoản hệ thống'}
                    </p>
                    <p className="text-[11px] text-muted truncate">
                      {member.user?.email || 'Không có email'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${MEMBER_ROLE_BADGE_STYLES[member.memberRole]}`}
                  >
                    {getSupportMemberRoleLabel(member.memberRole)}
                  </span>
                  {showRemoveAction && (
                    <button
                      type="button"
                      disabled={isRemoving}
                      onClick={() => onRemoveCollaborator?.(member)}
                      title={`Xóa ${member.user?.fullName || 'quản trị viên'} khỏi hỗ trợ`}
                      aria-label={`Xóa ${member.user?.fullName || 'quản trị viên'} khỏi hỗ trợ`}
                      className="inline-flex items-center gap-1 rounded-lg border border-error/30 bg-card px-2 py-1 text-[11px] font-semibold text-error hover:bg-error/10 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <UserMinusIcon className="w-3 h-3" />
                      <span>{isRemovingThis ? 'Đang xóa...' : 'Xóa'}</span>
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

export const SupportHistoryTimeline: React.FC<{
  histories: SupportHistoryItem[];
  title?: string;
}> = ({ histories, title = 'Lịch sử xử lý' }) => {
  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
          <HistoryIcon className="w-3.5 h-3.5" />
          <span>{title}</span>
        </h3>
        <span className="text-xs text-muted tabular-nums">
          {histories.length} sự kiện
        </span>
      </div>

      {histories.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-background/40 px-3.5 py-3 text-xs text-muted">
          Chưa có lịch sử hoạt động nào được ghi nhận.
        </p>
      ) : (
        <ol className="space-y-2">
          {histories.map((item) => (
            <li
              key={item.id}
              className="rounded-xl border border-border bg-background/40 px-3.5 py-2.5 space-y-1"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-md border border-border bg-card px-2 py-0.5 text-[11px] font-semibold text-foreground">
                  {getSupportHistoryActionLabel(item.action)}
                </span>
                <span className="text-[11px] text-muted tabular-nums">
                  {formatDateTime(item.createdAt)}
                </span>
              </div>
              <p className="text-xs text-foreground leading-relaxed">
                {formatSupportHistoryDetail(item.detail)}
              </p>
              {item.actor && (
                <p className="text-[11px] text-muted">
                  Thực hiện bởi: {item.actor.fullName}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
};

export const SupportReadinessBlock: React.FC<{
  hasConversation: boolean;
  conversationStatus?: SupportConversationStatus;
  memberCount?: number;
  action?: React.ReactNode;
}> = ({ hasConversation, conversationStatus, memberCount, action }) => {
  return (
    <section
      aria-label="Trạng thái sẵn sàng kênh hội thoại hỗ trợ"
      className="rounded-xl border border-dashed border-secondary-strong bg-secondary/20 p-4 space-y-2.5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-secondary-strong bg-card text-primary">
            <SupportHeadsetIcon className="w-4 h-4" />
          </span>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold text-foreground">
                {hasConversation
                  ? 'Không gian hội thoại đã sẵn sàng'
                  : 'Chờ khởi tạo hội thoại hỗ trợ'}
              </p>
              {hasConversation && conversationStatus && (
                <SupportConversationStatusBadge status={conversationStatus} />
              )}
              {typeof memberCount === 'number' && (
                <span className="text-[11px] text-muted tabular-nums">
                  {memberCount} thành viên
                </span>
              )}
            </div>
            <p className="text-xs text-muted leading-relaxed">
              {hasConversation
                ? 'Kênh hội thoại và danh sách thành viên đã được đồng bộ ở chế độ chỉ đọc. Luồng trao đổi tin nhắn sẽ được kích hoạt tại đây trong giai đoạn tiếp theo.'
                : 'Hội thoại hỗ trợ sẽ được khởi tạo tự động ngay khi Quản trị viên tiếp nhận yêu cầu này.'}
            </p>
          </div>
        </div>

        {action && <div className="shrink-0">{action}</div>}
      </div>
    </section>
  );
};
