import React from 'react';
import {
  AppImage,
  ErrorState,
  LoadingState,
  formatDateTime,
  formatRelativeTime,
} from '@/core';
import {
  getSupportCategoryLabel,
  getSupportConversationStatusLabel,
  getSupportConversationTypeLabel,
  getSupportHistoryActionLabel,
  getSupportMemberRoleLabel,
  getSupportRequestStatusLabel,
  type SupportConversationDetail,
  type SupportConversationMember,
  type SupportRequestStatus,
  type SupportUserSummary,
} from '@/features/support';
import {
  ChatBubbleOutlineIcon,
  ClockIcon,
  ShieldCheckIcon,
  UsersIcon,
} from '../home/ClientIcons';

export interface SupportConversationReadinessPanelProps {
  conversation: SupportConversationDetail | null;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}

const REQUEST_STATUS_BADGE_CLASSES: Record<SupportRequestStatus, string> = {
  PENDING: 'border-warning/30 bg-warning/10 text-warning',
  IN_PROGRESS: 'border-info/30 bg-info/10 text-info',
  RESOLVED: 'border-success/30 bg-success/10 text-success',
  CLOSED: 'border-border bg-background text-muted',
};

const ParticipantCard: React.FC<{
  user: SupportUserSummary | null;
  roleLabel: string;
  isPrimary?: boolean;
}> = ({ user, roleLabel, isPrimary = false }) => {
  const fullName = user?.fullName?.trim() || 'Quản trị viên Lyora';
  const initial = fullName.charAt(0).toUpperCase();

  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${
        isPrimary
          ? 'border-secondary-strong bg-secondary/25'
          : 'border-border bg-background/60'
      }`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="relative h-10 w-10 shrink-0 rounded-full">
          {user?.avatarUrl ? (
            <AppImage
              src={user.avatarUrl}
              alt={fullName}
              rounded
              className="h-10 w-10 border border-border"
            />
          ) : (
            <span className="grid h-10 w-10 place-items-center rounded-full border border-border bg-secondary text-sm font-bold text-primary-active">
              {initial}
            </span>
          )}
          {user?.isOnline && (
            <span
              aria-label="Đang trực tuyến"
              className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-success ring-2 ring-card"
            />
          )}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">
            {fullName}
          </p>
          <p className="truncate text-xs text-muted">
            {user?.email || 'Đội ngũ Quản trị viên Lyora'}
          </p>
        </div>
      </div>

      <span
        className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
          isPrimary
            ? 'border-primary/30 bg-secondary text-primary-active'
            : 'border-border bg-card text-foreground'
        }`}
      >
        {roleLabel}
      </span>
    </div>
  );
};

export const SupportConversationReadinessPanel: React.FC<
  SupportConversationReadinessPanelProps
> = ({ conversation, isLoading, isError, onRetry }) => {
  if (isLoading) {
    return (
      <LoadingState
        variant="skeleton-cards"
        count={2}
        label="Đang tải thông tin hội thoại hỗ trợ..."
      />
    );
  }

  if (isError || !conversation) {
    return (
      <ErrorState
        title="Không thể tải chi tiết hội thoại hỗ trợ"
        description="Đã xảy ra lỗi khi lấy thông tin thành viên và lịch sử xử lý."
        onRetry={onRetry}
      />
    );
  }

  const activeMembers = conversation.members.filter(
    (member) => member.isActive,
  );
  const primaryMember: SupportConversationMember | undefined =
    activeMembers.find((member) => member.memberRole === 'PRIMARY_ADMIN');
  const primaryAdminUser =
    conversation.primaryAdmin ?? primaryMember?.user ?? null;

  const collaboratingAdmins = activeMembers.filter(
    (member) => member.memberRole === 'ADMIN_COLLABORATOR',
  );

  const isActive = conversation.status === 'ACTIVE';

  return (
    <div className="space-y-5">
      {/* Header Metadata Card */}
      <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full border border-secondary-strong bg-secondary/50 px-2.5 py-0.5 text-xs font-semibold text-primary-active">
                {getSupportConversationTypeLabel(conversation.type)}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                  isActive
                    ? 'border-success/30 bg-success/10 text-success'
                    : 'border-border bg-background text-muted'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isActive ? 'bg-success' : 'bg-muted'
                  }`}
                />
                {getSupportConversationStatusLabel(conversation.status)}
              </span>
              {conversation.request && (
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                    REQUEST_STATUS_BADGE_CLASSES[conversation.request.status]
                  }`}
                >
                  {getSupportRequestStatusLabel(conversation.request.status)}
                </span>
              )}
            </div>

            <h2 className="text-lg font-semibold text-foreground leading-snug">
              {conversation.subject}
            </h2>
            <p className="text-xs text-muted">
              Khởi tạo lúc {formatDateTime(conversation.createdAt)} · Cập nhật{' '}
              {formatRelativeTime(conversation.updatedAt)}
            </p>
          </div>
        </div>

        {conversation.request && (
          <div className="rounded-xl border border-border bg-background/60 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-foreground">
                Nội dung yêu cầu gốc
              </span>
              <span className="rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-medium text-foreground">
                {getSupportCategoryLabel(conversation.request.category)}
              </span>
            </div>
            <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">
              {conversation.request.description}
            </p>
          </div>
        )}
      </section>

      {/* Participants Section */}
      <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <UsersIcon className="w-4 h-4 text-primary" />
          <h3 className="text-base font-semibold text-foreground">
            Đội ngũ Quản trị viên tham gia
          </h3>
        </div>

        <div className="space-y-3">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-muted">
              Quản trị viên phụ trách chính
            </p>
            {primaryAdminUser ? (
              <ParticipantCard
                user={primaryAdminUser}
                roleLabel={getSupportMemberRoleLabel('PRIMARY_ADMIN')}
                isPrimary
              />
            ) : (
              <div className="rounded-xl border border-dashed border-border bg-background/60 px-3.5 py-3 text-xs text-muted">
                Chưa có thông tin Quản trị viên phụ trách chính.
              </div>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-muted">
              Quản trị viên hỗ trợ ({collaboratingAdmins.length})
            </p>
            {collaboratingAdmins.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-background/60 px-3.5 py-3 text-xs text-muted">
                Chưa có Quản trị viên hỗ trợ bổ sung trong hội thoại này.
              </div>
            ) : (
              <div className="space-y-2">
                {collaboratingAdmins.map((member) => (
                  <ParticipantCard
                    key={member.id}
                    user={member.user}
                    roleLabel={getSupportMemberRoleLabel(member.memberRole)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Readiness Placeholder for Future Messaging */}
      <section className="rounded-2xl border border-border bg-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheckIcon className="w-4 h-4 text-primary" />
          <h3 className="text-base font-semibold text-foreground">
            Trạng thái kênh trao đổi hỗ trợ
          </h3>
        </div>

        <div className="rounded-xl border border-dashed border-secondary-strong bg-secondary/20 p-5 text-center space-y-2">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-card border border-border text-primary">
            <ChatBubbleOutlineIcon className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-foreground">
            {isActive
              ? 'Kênh hội thoại hỗ trợ đã được thiết lập và sẵn sàng'
              : 'Hội thoại hỗ trợ đã được đóng'}
          </p>
          <p className="mx-auto max-w-lg text-xs text-muted leading-relaxed">
            {isActive
              ? 'Phòng trao đổi giữa bạn và Quản trị viên phụ trách đã được khởi tạo tách biệt hoàn toàn với hộp thư bạn bè. Khu vực nhắn tin trực tiếp sẽ được tích hợp tại đây trong giai đoạn tiếp theo.'
              : 'Yêu cầu hỗ trợ hoặc hội thoại này đã kết thúc xử lý. Toàn bộ thông tin người phụ trách và lịch sử thao tác vẫn được lưu trữ để bạn tra cứu khi cần.'}
          </p>
        </div>
      </section>

      {/* History Timeline */}
      <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ClockIcon className="w-4 h-4 text-primary" />
          <h3 className="text-base font-semibold text-foreground">
            Lịch sử xử lý
          </h3>
        </div>

        {conversation.histories.length === 0 ? (
          <p className="text-sm text-muted">Chưa có lịch sử cập nhật nào.</p>
        ) : (
          <ol className="space-y-3">
            {conversation.histories.map((item) => (
              <li
                key={item.id}
                className="flex items-start gap-3 rounded-xl border border-border bg-background/50 p-3.5"
              >
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-full border border-border bg-card px-2 py-0.5 text-xs font-semibold text-foreground">
                      {getSupportHistoryActionLabel(item.action)}
                    </span>
                    <span className="text-xs text-muted tabular-nums">
                      {formatDateTime(item.createdAt)}
                    </span>
                  </div>
                  <p className="text-sm text-foreground leading-relaxed">
                    {item.detail}
                  </p>
                  {item.actor && (
                    <p className="text-xs text-muted">
                      Thực hiện bởi{' '}
                      <span className="font-medium text-foreground">
                        {item.actor.fullName}
                      </span>{' '}
                      · {formatRelativeTime(item.createdAt)}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
};
