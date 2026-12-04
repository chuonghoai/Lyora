import React, { useState } from 'react';
import { AppImage, formatDateTime, formatRelativeTime } from '@/core';
import {
  formatSupportHistoryDetail,
  getSupportCategoryLabel,
  getSupportConversationTypeLabel,
  getSupportHistoryActionLabel,
  getSupportMemberRoleLabel,
  type SupportConversationMediaItem,
} from '@/features/support';
import {
  CloseIcon,
  EditIcon,
  ExternalArrowIcon,
  HistoryIcon,
  ImageIcon,
  LockIcon,
  SupportHeadsetIcon,
  UserMinusIcon,
  UserPlusIcon,
  UsersIcon,
  VideoIcon,
} from '../components/AdminIcons';
import {
  SupportConversationStatusBadge,
  SupportConversationTypeBadge,
  SupportRequestStatusBadge,
  SupportUserAvatar,
} from '../support/SupportUiBlocks';
import type { AdminMessagesController } from './admin-messages.controller';

export interface AdminConversationDetailPanelProps {
  controller: AdminMessagesController;
}

type MediaFilter = 'ALL' | 'IMAGE' | 'VIDEO';

export const AdminConversationDetailPanel: React.FC<
  AdminConversationDetailPanelProps
> = ({ controller }) => {
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>('ALL');
  const conversation = controller.activeConversation;

  if (!conversation) return null;

  const isClientConversation =
    conversation.type === 'SUPPORT' || conversation.type === 'ADMIN_OUTREACH';
  const isGroup = conversation.type === 'ADMIN_GROUP';
  const isDirectAdmin = conversation.type === 'ADMIN_DIRECT';
  const activeMembers = conversation.members.filter((m) => m.isActive);
  const peerAdmin = isDirectAdmin
    ? activeMembers.find((m) => m.userId !== controller.currentUserId)?.user
    : null;

  const displayName = isClientConversation
    ? conversation.client?.fullName || 'Người dùng'
    : isDirectAdmin
      ? peerAdmin?.fullName || conversation.subject
      : conversation.subject;

  const displayEmail = isClientConversation
    ? conversation.client?.email
    : isDirectAdmin
      ? peerAdmin?.email
      : null;

  const displayAvatar = isClientConversation
    ? (conversation.client?.avatarUrl ?? null)
    : isDirectAdmin
      ? (peerAdmin?.avatarUrl ?? null)
      : (conversation.avatarUrl ?? null);

  const initial = displayName.charAt(0).toUpperCase() || 'L';

  const canAddAdmin =
    !conversation.isLocked &&
    conversation.type !== 'ADMIN_DIRECT' &&
    conversation.status === 'ACTIVE';

  const filteredMedia: SupportConversationMediaItem[] =
    conversation.mediaItems.filter((item) =>
      mediaFilter === 'ALL' ? true : item.type === mediaFilter,
    );

  return (
    <aside
      aria-label="Chi tiết hội thoại"
      className="flex h-full w-full flex-col border-l border-border bg-card lg:w-80 xl:w-96 shrink-0"
    >
      {/* Header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-4">
        <h3 className="text-base font-semibold text-foreground">
          Chi tiết hội thoại
        </h3>
        <button
          type="button"
          onClick={controller.handleCloseDetailPanel}
          aria-label="Đóng chi tiết hội thoại"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-background hover:text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <CloseIcon className="w-5 h-5" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-border">
        {/* Summary Card */}
        <section className="p-5 flex flex-col items-center text-center space-y-2.5">
          {displayAvatar ? (
            <AppImage
              src={displayAvatar}
              alt={displayName}
              rounded
              className="h-16 w-16 border border-border shadow-xs"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-full border border-border bg-secondary text-xl font-bold text-primary-active">
              {isGroup ? <UsersIcon className="w-7 h-7" /> : <span>{initial}</span>}
            </div>
          )}

          <div className="space-y-1 min-w-0 w-full">
            {isGroup ? (
              <div className="flex items-center justify-center gap-1.5 min-w-0">
                <h4 className="text-base font-bold text-foreground truncate">
                  {displayName}
                </h4>
                <button
                  type="button"
                  onClick={() =>
                    controller.handleOpenRenameGroupModal(
                      conversation.subject,
                      conversation.avatarUrl,
                    )
                  }
                  aria-label="Sửa tên và ảnh đại diện nhóm"
                  title="Sửa tên và ảnh đại diện nhóm"
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted hover:bg-background hover:text-primary transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <EditIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <h4 className="text-base font-bold text-foreground truncate">
                {displayName}
              </h4>
            )}
            {displayEmail ? (
              <p className="text-xs text-muted truncate">{displayEmail}</p>
            ) : (
              <p className="text-xs text-muted">
                {getSupportConversationTypeLabel(conversation.type)}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
            <SupportConversationTypeBadge type={conversation.type} />
            <SupportConversationStatusBadge status={conversation.status} />
            {conversation.isLocked && (
              <span className="inline-flex items-center gap-1 rounded-full border border-warning/35 bg-warning/10 px-2 py-0.5 text-[11px] font-semibold text-warning">
                <LockIcon className="w-3 h-3" />
                Khóa gửi tin
              </span>
            )}
          </div>

          {/* Context Actions (Client support only; group actions live in Workspace Settings menu) */}
          {isClientConversation && canAddAdmin && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2 w-full">
              <button
                type="button"
                onClick={() =>
                  controller.handleOpenAddMemberModal(conversation.id)
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-semibold text-foreground hover:border-secondary-strong hover:text-primary transition-colors cursor-pointer"
              >
                <UserPlusIcon className="w-3.5 h-3.5 text-primary" />
                <span>Thêm Admin</span>
              </button>
            </div>
          )}
        </section>

        {/* Client Only Section: Danh sách yêu cầu hỗ trợ */}
        {isClientConversation && (
          <section
            aria-label="Danh sách yêu cầu cần hỗ trợ"
            className="p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h5 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                <SupportHeadsetIcon className="w-3.5 h-3.5 text-primary" />
                <span>Yêu cầu cần hỗ trợ</span>
              </h5>
              <span className="text-xs text-muted tabular-nums">
                {conversation.requests.length} yêu cầu
              </span>
            </div>

            {conversation.requests.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-background/50 p-3 text-xs text-muted">
                {conversation.relatedEntityType === 'POST_APPEAL'
                  ? 'Hội thoại này được khởi tạo từ luồng khiếu nại bài viết.'
                  : 'Chưa có yêu cầu hỗ trợ nào liên kết.'}
              </p>
            ) : (
              <ul className="space-y-2">
                {conversation.requests.map((req) => (
                  <li key={req.id}>
                    <button
                      type="button"
                      onClick={() => controller.handleOpenSupportRequest(req.id)}
                      className="group w-full rounded-xl border border-border bg-background/50 p-3 text-left hover:border-secondary-strong hover:bg-secondary/20 transition-colors cursor-pointer space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <SupportRequestStatusBadge status={req.status} />
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-primary group-hover:underline">
                          Mở
                          <ExternalArrowIcon className="w-3 h-3" />
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-foreground line-clamp-2 leading-snug">
                        {req.title}
                      </p>
                      <p className="text-[11px] text-muted tabular-nums">
                        {getSupportCategoryLabel(req.category)} ·{' '}
                        {formatRelativeTime(req.createdAt)}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* Shared Section (Both Client and Admin): Media Ảnh / Video */}
        <section aria-label="Danh sách ảnh và video" className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h5 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
              <ImageIcon className="w-3.5 h-3.5 text-primary" />
              <span>Ảnh & Video</span>
            </h5>
            <span className="text-xs text-muted tabular-nums">
              {conversation.mediaItems.length} tệp
            </span>
          </div>

          <div
            role="tablist"
            aria-label="Lọc danh sách media"
            className="grid grid-cols-3 rounded-lg border border-border bg-background p-1 gap-1"
          >
            {(
              [
                { value: 'ALL', label: 'Tất cả' },
                { value: 'IMAGE', label: 'Ảnh' },
                { value: 'VIDEO', label: 'Video' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="tab"
                aria-selected={mediaFilter === opt.value}
                onClick={() => setMediaFilter(opt.value)}
                className={`rounded-md py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  mediaFilter === opt.value
                    ? 'bg-card text-primary shadow-xs border border-border'
                    : 'text-muted hover:text-foreground'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {filteredMedia.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-background/50 p-4 text-center space-y-1.5">
              <div className="mx-auto flex h-8 w-8 items-center justify-center rounded-full bg-card border border-border text-muted">
                {mediaFilter === 'VIDEO' ? (
                  <VideoIcon className="w-4 h-4" />
                ) : (
                  <ImageIcon className="w-4 h-4" />
                )}
              </div>
              <p className="text-xs font-medium text-foreground">
                Chưa có {mediaFilter === 'IMAGE' ? 'hình ảnh' : mediaFilter === 'VIDEO' ? 'video' : 'ảnh hoặc video'} nào
              </p>
              <p className="text-[11px] text-muted leading-relaxed">
                Ảnh và video được chia sẻ trong hội thoại sẽ tự động lưu và hiển thị tại đây.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1.5">
              {filteredMedia.map((media) => (
                <a
                  key={media.id}
                  href={media.url}
                  target="_blank"
                  rel="noreferrer"
                  className="group relative aspect-square overflow-hidden rounded-lg border border-border bg-background"
                >
                  <AppImage
                    src={media.thumbnailUrl || media.url}
                    alt={media.fileName || 'Media hội thoại'}
                    className="h-full w-full object-cover"
                  />
                  {media.type === 'VIDEO' && (
                    <span className="absolute bottom-1 right-1 inline-flex items-center justify-center rounded bg-foreground/75 p-1 text-on-primary">
                      <VideoIcon className="w-3 h-3" />
                    </span>
                  )}
                </a>
              ))}
            </div>
          )}
        </section>

        {/* Members Section (hidden for Admin 1-1 direct conversations) */}
        {!isDirectAdmin && (
          <section aria-label="Thành viên hội thoại" className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h5 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                <UsersIcon className="w-3.5 h-3.5 text-primary" />
                <span>{isGroup ? 'Thành viên nhóm' : 'Thành viên'}</span>
              </h5>
              <span className="text-xs text-muted tabular-nums">
                {activeMembers.length} thành viên
              </span>
            </div>

            <ul className="space-y-2">
              {activeMembers.map((member) => {
                const canRemove =
                  controller.isPrimaryAdminOfActive &&
                  member.memberRole === 'ADMIN_COLLABORATOR';

                const roleLabel = isGroup
                  ? member.memberRole === 'PRIMARY_ADMIN'
                    ? 'Trưởng nhóm'
                    : 'Thành viên'
                  : getSupportMemberRoleLabel(member.memberRole);

                const isSelf = member.userId === controller.currentUserId;

                return (
                  <li
                    key={member.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background/40 p-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <SupportUserAvatar
                        user={member.user}
                        fallbackLabel={roleLabel}
                        sizeClassName="h-8 w-8"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground truncate">
                          {member.user?.fullName || 'Tài khoản hệ thống'}
                          {isSelf && (
                            <span className="ml-1 text-[11px] font-medium text-primary">
                              (Bạn)
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-muted truncate">
                          {roleLabel}
                        </p>
                      </div>
                    </div>

                    {canRemove && (
                      <button
                        type="button"
                        onClick={() => controller.handleRequestRemoveMember(member)}
                        title={`Xóa ${member.user?.fullName || 'quản trị viên'}`}
                        aria-label={`Xóa ${member.user?.fullName || 'quản trị viên'}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-error/30 bg-card px-2 py-1 text-[11px] font-semibold text-error hover:bg-error/10 transition-colors cursor-pointer"
                      >
                        <UserMinusIcon className="w-3 h-3" />
                        <span>Xóa</span>
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* History Timeline */}
        <section aria-label="Lịch sử hội thoại" className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h5 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
              <HistoryIcon className="w-3.5 h-3.5 text-primary" />
              <span>Lịch sử hội thoại</span>
            </h5>
            <span className="text-xs text-muted tabular-nums">
              {conversation.histories.length}
            </span>
          </div>

          {conversation.histories.length === 0 ? (
            <p className="text-xs text-muted">Chưa có lịch sử ghi nhận.</p>
          ) : (
            <ol className="space-y-2">
              {conversation.histories.map((item) => (
                <li
                  key={item.id}
                  className="rounded-xl border border-border bg-background/40 px-3 py-2 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-foreground">
                      {getSupportHistoryActionLabel(item.action)}
                    </span>
                    <span className="text-[10px] text-muted tabular-nums">
                      {formatDateTime(item.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-muted leading-relaxed">
                    {formatSupportHistoryDetail(item.detail)}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </aside>
  );
};
