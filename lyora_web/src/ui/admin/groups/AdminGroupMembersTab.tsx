import React from 'react';
import { Link } from 'react-router-dom';
import {
  AppImage,
  Button,
  EmptyState,
  ErrorState,
  formatRelativeTime,
  LoadingState,
} from '@/core';
import { getAdminUserDetailPath } from '@/routes/paths';
import { SearchIcon, UsersIcon } from '../components/AdminIcons';
import type {
  AdminGroupDetailController,
  AdminGroupMemberRoleFilter,
} from './admin-group-detail.controller';

export interface AdminGroupMembersTabProps {
  controller: AdminGroupDetailController;
}

export const AdminGroupMembersTab: React.FC<AdminGroupMembersTabProps> = ({
  controller,
}) => {
  const group = controller.group;
  if (!group) return null;

  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-foreground">
            Thành viên hội nhóm ({group.membersCount.toLocaleString('vi-VN')})
          </h2>
          <p className="text-xs text-muted mt-0.5">
            Tra cứu thành viên, phân quyền quản trị hoặc mời thành viên ra khỏi nhóm.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <SearchIcon className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={controller.memberSearch}
              onChange={(e) => controller.handleMemberSearchChange(e.target.value)}
              placeholder="Tìm kiếm thành viên..."
              className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted focus:border-primary focus:bg-card focus:outline-none"
            />
          </div>

          <select
            aria-label="Lọc theo vai trò thành viên"
            value={controller.memberRoleFilter}
            onChange={(e) =>
              controller.handleMemberRoleFilterChange(
                e.target.value as AdminGroupMemberRoleFilter,
              )
            }
            className="h-9 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
          >
            <option value="ALL">Mọi vai trò</option>
            <option value="OWNER">Trưởng nhóm</option>
            <option value="ADMIN">Quản trị viên</option>
            <option value="MEMBER">Thành viên</option>
          </select>
        </div>
      </div>

      {controller.isLoadingMembers ? (
        <LoadingState
          variant="skeleton-list"
          count={4}
          label="Đang tải danh sách thành viên..."
        />
      ) : controller.isMembersError ? (
        <ErrorState
          compact
          title="Không thể tải danh sách thành viên"
          description="Vui lòng thử lại sau."
          onRetry={controller.handleRetryMembers}
        />
      ) : controller.members.length === 0 ? (
        <EmptyState
          compact
          icon={<UsersIcon className="w-5 h-5" />}
          title="Không tìm thấy thành viên"
          description="Thử nhập từ khóa khác hoặc thay đổi bộ lọc vai trò."
        />
      ) : (
        <div className="divide-y divide-border">
          {controller.members.map((member) => {
            const roleBadge =
              member.role === 'OWNER'
                ? { label: 'Trưởng nhóm', cls: 'bg-primary text-on-primary' }
                : member.role === 'ADMIN'
                  ? {
                      label: 'Quản trị viên',
                      cls: 'bg-secondary text-primary-active',
                    }
                  : {
                      label: 'Thành viên',
                      cls: 'bg-background text-muted border border-border',
                    };

            const isBusy = controller.busyMemberId === member.userId;

            return (
              <div
                key={member.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <Link
                  to={getAdminUserDetailPath(member.userId)}
                  className="flex items-center gap-3 min-w-0 flex-1 hover:opacity-85"
                >
                  {member.user.avatarUrl ? (
                    <AppImage
                      src={member.user.avatarUrl}
                      alt={member.user.fullName}
                      rounded
                      className="h-10 w-10 shrink-0 border border-border"
                    />
                  ) : (
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-secondary text-xs font-bold text-primary-active">
                      {member.user.fullName.charAt(0).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-semibold text-foreground truncate">
                        {member.user.fullName}
                      </p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${roleBadge.cls}`}
                      >
                        {roleBadge.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted truncate">
                      {member.user.email ? `${member.user.email} · ` : ''}
                      {member.joinedAt
                        ? `Tham gia ${formatRelativeTime(member.joinedAt)}`
                        : 'Thành viên nhóm'}
                    </p>
                  </div>
                </Link>

                {member.role !== 'OWNER' && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() =>
                        void controller.handleChangeMemberRole(
                          member.userId,
                          member.role === 'ADMIN' ? 'MEMBER' : 'ADMIN',
                        )
                      }
                      className="h-8 px-2.5 text-xs"
                    >
                      {member.role === 'ADMIN'
                        ? 'Gỡ quyền quản trị'
                        : 'Bổ nhiệm quản trị'}
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => controller.handleOpenTransferOwnerConfirm(member)}
                      className="h-8 px-2.5 text-xs border-primary/40 text-primary hover:bg-secondary/50"
                    >
                      Chuyển quyền trưởng nhóm
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => controller.handleOpenRemoveMemberConfirm(member)}
                      className="h-8 px-2.5 text-xs border-error/40 text-error hover:bg-error/10"
                    >
                      Mời ra khỏi nhóm
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {controller.membersMeta && controller.membersMeta.totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-2 border-t border-border">
          <Button
            type="button"
            variant="outline"
            disabled={!controller.membersMeta.hasPrevPage}
            onClick={() =>
              controller.handleChangeMembersPage(controller.membersPage - 1)
            }
            className="h-8 px-3 text-xs"
          >
            Trang trước
          </Button>
          <span className="text-xs text-muted tabular-nums">
            Trang {controller.membersMeta.page} /{' '}
            {controller.membersMeta.totalPages}
          </span>
          <Button
            type="button"
            variant="outline"
            disabled={!controller.membersMeta.hasNextPage}
            onClick={() =>
              controller.handleChangeMembersPage(controller.membersPage + 1)
            }
            className="h-8 px-3 text-xs"
          >
            Trang sau
          </Button>
        </div>
      )}
    </section>
  );
};
