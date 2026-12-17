import React from 'react';
import { Link } from 'react-router-dom';
import { AppImage, Button, formatDateTime } from '@/core';
import { getAdminUserDetailPath } from '@/routes/paths';
import {
  AvatarViolationButton,
  CoverViolationButton,
  PostViolationBadge,
} from '@/ui/shared/ViolationIndicators';
import {
  FlagIcon,
  GlobeIcon,
  LockIcon,
  SettingsIcon,
  ShieldCheckIcon,
  TrashIcon,
  UnlockIcon,
} from '../components/AdminIcons';
import type { AdminGroupDetailController } from './admin-group-detail.controller';

export interface AdminGroupDetailHeaderProps {
  controller: AdminGroupDetailController;
}

export const AdminGroupDetailHeader: React.FC<AdminGroupDetailHeaderProps> = ({
  controller,
}) => {
  const group = controller.group;
  if (!group) return null;

  const pendingRequestsCount = group.pendingRequestsCount ?? 0;
  const pendingPostsCount = group.pendingPostsCount ?? 0;

  return (
    <section
      aria-label="Tổng quan hội nhóm"
      className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
    >
      {/* Cover banner + Flag Cover Action */}
      <div
        className={`relative h-52 sm:h-64 lg:h-72 w-full bg-secondary/45 border-b overflow-hidden ${
          group.coverViolation
            ? 'border-error ring-2 ring-inset ring-error'
            : 'border-border'
        }`}
      >
        {group.coverUrl ? (
          <AppImage
            src={group.coverUrl}
            alt={`Ảnh bìa ${group.name}`}
            className="h-full w-full rounded-none object-cover"
          />
        ) : (
          <div className="h-full w-full bg-secondary/50" />
        )}

        {group.coverViolation && (
          <CoverViolationButton
            onClick={() =>
              controller.handleOpenViolationDetail({
                kind: 'COVER',
                subjectName: group.name,
                reason: group.coverViolation!.reason,
                flaggedAt: group.coverViolation!.flaggedAt,
                evidenceUrl:
                  group.coverViolation!.evidenceUrl ?? group.coverUrl ?? null,
              })
            }
            className="absolute right-4 top-4 z-20"
          />
        )}

        <div className="absolute right-4 bottom-4 flex flex-wrap items-center gap-2 z-20">
          {group.coverViolation && (
            <button
              type="button"
              disabled={controller.isModeratingMedia}
              onClick={() => void controller.handleClearCoverViolation()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-primary shadow-sm hover:bg-background transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <span>Gỡ vi phạm ảnh bìa</span>
            </button>
          )}

          <button
            type="button"
            disabled={!group.coverUrl || controller.isModeratingMedia}
            onClick={() => controller.handleOpenActionModal('flag-cover')}
            title={
              group.coverUrl
                ? 'Đánh dấu vi phạm ảnh bìa'
                : 'Hội nhóm chưa có ảnh bìa'
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground shadow-sm hover:bg-background hover:text-warning transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <FlagIcon className="w-3.5 h-3.5 text-warning" />
            <span>
              {group.coverViolation
                ? 'Cập nhật vi phạm ảnh bìa'
                : 'Đánh dấu vi phạm ảnh bìa'}
            </span>
          </button>
        </div>
      </div>

      <div className="px-4 sm:px-6 pb-4 sm:pb-6 pt-0">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 -mt-14 sm:-mt-20">
          <div className="flex flex-col sm:flex-row sm:items-end gap-4 min-w-0">
            {/* Overlapping Avatar + Avatar Violation Controls */}
            <div className="flex flex-col items-start gap-2 shrink-0">
              <div className="relative">
                <div
                  className={`relative z-10 h-28 w-28 sm:h-36 sm:w-36 overflow-hidden rounded-2xl bg-secondary shadow-sm flex items-center justify-center ${
                    group.avatarViolation
                      ? 'border-4 border-card ring-[3px] ring-error'
                      : 'border-4 border-card'
                  }`}
                >
                  {group.avatarUrl ? (
                    <AppImage
                      src={group.avatarUrl}
                      alt={group.name}
                      className="h-full w-full rounded-none object-cover"
                    />
                  ) : (
                    <span className="text-4xl sm:text-5xl font-bold text-primary-active">
                      {group.name.charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>

                {group.avatarViolation && (
                  <AvatarViolationButton
                    size="lg"
                    onClick={() =>
                      controller.handleOpenViolationDetail({
                        kind: 'AVATAR',
                        subjectName: group.name,
                        reason: group.avatarViolation!.reason,
                        flaggedAt: group.avatarViolation!.flaggedAt,
                        evidenceUrl:
                          group.avatarViolation!.evidenceUrl ??
                          group.avatarUrl ??
                          null,
                      })
                    }
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={!group.avatarUrl || controller.isModeratingMedia}
                  onClick={() => controller.handleOpenActionModal('flag-avatar')}
                  title={
                    group.avatarUrl
                      ? 'Đánh dấu vi phạm ảnh đại diện'
                      : 'Hội nhóm chưa có ảnh đại diện'
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:text-warning hover:border-warning/40 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <FlagIcon className="w-3 h-3 text-warning" />
                  <span>
                    {group.avatarViolation
                      ? 'Cập nhật vi phạm avatar'
                      : 'Vi phạm ảnh đại diện'}
                  </span>
                </button>

                {group.avatarViolation && (
                  <button
                    type="button"
                    disabled={controller.isModeratingMedia}
                    onClick={() => void controller.handleClearAvatarViolation()}
                    className="inline-flex items-center rounded-lg border border-border bg-card px-2 py-1 text-xs font-medium text-primary hover:bg-secondary/50 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Gỡ vi phạm
                  </button>
                )}
              </div>
            </div>

            {/* Group Title, Badges, Creator & Counts */}
            <div className="min-w-0 pt-1 sm:pb-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold text-foreground truncate">
                  {group.name}
                </h1>

                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    group.isLocked
                      ? 'border-error/35 bg-error/10 text-error'
                      : 'border-success/35 bg-success/10 text-success'
                  }`}
                >
                  {group.isLocked ? 'Tạm khóa' : 'Hoạt động'}
                </span>

                {group.requirePostApproval && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-warning/35 bg-warning/10 px-2.5 py-0.5 text-[11px] font-semibold text-warning">
                    <ShieldCheckIcon className="w-3.5 h-3.5" />
                    <span>Có kiểm duyệt bài</span>
                  </span>
                )}

                {group.isViolationFlagged && (
                  <PostViolationBadge
                    ariaLabel="Xem chi tiết vi phạm hội nhóm"
                    onClick={() =>
                      controller.handleOpenViolationDetail({
                        kind: 'GROUP',
                        subjectName: group.name,
                        reason:
                          group.violationReason ??
                          'Hội nhóm bị gắn cờ vi phạm tiêu chuẩn cộng đồng.',
                        flaggedAt: group.violationFlaggedAt,
                      })
                    }
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                <span className="inline-flex items-center gap-1 font-medium text-foreground">
                  {group.privacy === 'PRIVATE' ? (
                    <>
                      <LockIcon className="w-3.5 h-3.5 text-warning" />
                      <span>Riêng tư</span>
                    </>
                  ) : (
                    <>
                      <GlobeIcon className="w-3.5 h-3.5 text-primary" />
                      <span>Công khai</span>
                    </>
                  )}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {group.membersCount.toLocaleString('vi-VN')} thành viên
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {group.postsCount.toLocaleString('vi-VN')} bài viết
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Tạo bởi{' '}
                  <Link
                    to={getAdminUserDetailPath(group.creator.id)}
                    className="font-semibold text-foreground hover:text-primary hover:underline"
                  >
                    {group.creator.fullName}
                  </Link>
                </span>
              </div>
            </div>
          </div>

          {/* Admin Moderation Action Zone */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              disabled={controller.isModeratingMedia}
              onClick={() => controller.handleOpenActionModal('flag-group')}
              className="h-9 px-3 text-xs border-warning/40 text-warning hover:bg-warning/10"
            >
              <FlagIcon className="w-3.5 h-3.5" />
              <span>
                {group.isViolationFlagged
                  ? 'Cập nhật vi phạm'
                  : 'Đánh dấu vi phạm'}
              </span>
            </Button>

            {group.isViolationFlagged && (
              <Button
                type="button"
                variant="outline"
                disabled={controller.isModeratingMedia}
                onClick={controller.handleOpenClearGroupViolationConfirm}
                className="h-9 px-3 text-xs border-primary/40 text-primary hover:bg-secondary/50"
              >
                Gỡ vi phạm
              </Button>
            )}

            {group.isLocked ? (
              <Button
                type="button"
                variant="outline"
                onClick={controller.handleOpenUnlockConfirm}
                className="h-9 px-3 text-xs border-success/40 text-success hover:bg-success/10"
              >
                <UnlockIcon className="w-3.5 h-3.5" />
                <span>Mở khóa nhóm</span>
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => controller.handleOpenActionModal('lock')}
                className="h-9 px-3 text-xs border-warning/40 text-warning hover:bg-warning/10"
              >
                <LockIcon className="w-3.5 h-3.5" />
                <span>Tạm khóa nhóm</span>
              </Button>
            )}

            <Button
              type="button"
              variant="secondary"
              onClick={() => controller.handleSelectTab('settings')}
              className="h-9 px-3 text-xs"
            >
              <SettingsIcon className="w-3.5 h-3.5" />
              <span>Cấu hình nhóm</span>
            </Button>

            <Button
              type="button"
              variant="danger"
              onClick={() => controller.handleOpenActionModal('remove')}
              className="h-9 px-3 text-xs"
            >
              <TrashIcon className="w-3.5 h-3.5" />
              <span>Giải tán nhóm</span>
            </Button>
          </div>
        </div>

        {/* Violation Alert Banner */}
        {group.isViolationFlagged && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 space-y-1"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-warning">
                Hội nhóm đang bị gắn cờ vi phạm
              </p>
              {group.violationFlaggedAt && (
                <span className="text-xs text-muted tabular-nums">
                  Gắn cờ lúc: {formatDateTime(group.violationFlaggedAt)}
                </span>
              )}
            </div>
            <p className="text-sm font-medium text-foreground leading-relaxed whitespace-pre-line">
              {group.violationReason?.trim() ||
                'Hội nhóm đang bị cảnh báo vi phạm tiêu chuẩn cộng đồng.'}
            </p>
          </div>
        )}

        {/* Lock Alert Banner */}
        {group.isLocked && (
          <div
            role="alert"
            className="mt-3 rounded-xl border border-error/35 bg-error/10 px-4 py-3 space-y-1"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-error">
                Hội nhóm đang bị tạm khóa
              </p>
              {group.lockedAt && (
                <span className="text-xs text-muted tabular-nums">
                  Thời điểm khóa: {formatDateTime(group.lockedAt)}
                </span>
              )}
            </div>
            <p className="text-sm font-medium text-foreground leading-relaxed whitespace-pre-line">
              {group.lockedReason?.trim() ||
                'Nhóm tạm ngừng tiếp nhận thành viên mới và bài đăng mới theo quyết định quản trị hệ thống.'}
            </p>
          </div>
        )}

        {/* 5 Navigation Tabs */}
        <nav
          aria-label="Phân mục quản lý hội nhóm"
          className="mt-5 flex items-center gap-1 border-t border-border pt-3 overflow-x-auto"
        >
          <button
            type="button"
            onClick={() => controller.handleSelectTab('discussion')}
            className={`shrink-0 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              controller.activeTab === 'discussion'
                ? 'bg-secondary text-primary-active'
                : 'text-muted hover:bg-background hover:text-foreground'
            }`}
          >
            Thảo luận
          </button>

          <button
            type="button"
            onClick={() => controller.handleSelectTab('members')}
            className={`shrink-0 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer tabular-nums ${
              controller.activeTab === 'members'
                ? 'bg-secondary text-primary-active'
                : 'text-muted hover:bg-background hover:text-foreground'
            }`}
          >
            Thành viên ({group.membersCount.toLocaleString('vi-VN')})
          </button>

          <button
            type="button"
            onClick={() => controller.handleSelectTab('requests')}
            className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              controller.activeTab === 'requests'
                ? 'bg-secondary text-primary-active'
                : 'text-muted hover:bg-background hover:text-foreground'
            }`}
          >
            <span>Yêu cầu gia nhập</span>
            {pendingRequestsCount > 0 && (
              <span className="rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold text-on-primary tabular-nums">
                {pendingRequestsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => controller.handleSelectTab('pending-posts')}
            className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              controller.activeTab === 'pending-posts'
                ? 'bg-secondary text-primary-active'
                : 'text-muted hover:bg-background hover:text-foreground'
            }`}
          >
            <span>Duyệt bài viết</span>
            {pendingPostsCount > 0 && (
              <span className="rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold text-on-primary tabular-nums">
                {pendingPostsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => controller.handleSelectTab('settings')}
            className={`shrink-0 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              controller.activeTab === 'settings'
                ? 'bg-secondary text-primary-active'
                : 'text-muted hover:bg-background hover:text-foreground'
            }`}
          >
            Cài đặt
          </button>
        </nav>
      </div>
    </section>
  );
};
