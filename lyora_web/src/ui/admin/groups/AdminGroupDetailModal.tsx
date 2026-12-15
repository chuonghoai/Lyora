import React from 'react';
import { Link } from 'react-router-dom';
import {
  AppImage,
  Button,
  EmptyState,
  formatDateTime,
  formatRelativeTime,
  LoadingState,
} from '@/core';
import { getAdminUserDetailPath } from '@/routes/paths';
import {
  CloseIcon,
  GlobeIcon,
  LockIcon,
  TrashIcon,
  UnlockIcon,
  UsersIcon,
} from '../components/AdminIcons';
import type { AdminGroupsController } from './admin-groups.controller';

export interface AdminGroupDetailModalProps {
  controller: AdminGroupsController;
}

export const AdminGroupDetailModal: React.FC<AdminGroupDetailModalProps> = ({
  controller,
}) => {
  if (!controller.detailGroupId) return null;
  const group = controller.detailGroup;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Chi tiết hội nhóm cộng đồng"
      onClick={controller.handleCloseDetail}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-border bg-card shadow-md overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-border px-6 py-4">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-foreground truncate">
              {group ? group.name : 'Chi tiết hội nhóm'}
            </h2>
            {group && (
              <p className="text-xs text-muted mt-0.5 tabular-nums">
                ID: {group.id.slice(0, 8)} · Tạo ngày {formatDateTime(group.createdAt)}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={controller.handleCloseDetail}
            aria-label="Đóng chi tiết nhóm"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-background hover:text-foreground cursor-pointer"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="flex items-center gap-1 border-b border-border px-6 py-2 bg-background/50">
          {(
            [
              { id: 'overview', label: 'Tổng quan & Cấu hình' },
              {
                id: 'members',
                label: group ? `Thành viên (${group.membersCount})` : 'Thành viên',
              },
              {
                id: 'posts',
                label: group ? `Bài viết (${group.postsCount})` : 'Bài viết',
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => controller.handleChangeDetailTab(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                controller.detailTab === tab.id
                  ? 'bg-secondary text-primary'
                  : 'text-muted hover:bg-card hover:text-foreground'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-5">
          {controller.isLoadingDetail || !group ? (
            <LoadingState variant="skeleton-cards" count={2} label="Đang tải dữ liệu nhóm..." />
          ) : (
            <>
              {controller.detailTab === 'overview' && (
                <div className="space-y-5">
                  {/* Cover + Avatar */}
                  <div className="overflow-hidden rounded-xl border border-border bg-background/40">
                    {group.coverUrl && (
                      <div className="h-32 w-full">
                        <AppImage
                          src={group.coverUrl}
                          alt={group.name}
                          className="h-full w-full rounded-none object-cover"
                        />
                      </div>
                    )}
                    <div className="p-4 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        {group.avatarUrl ? (
                          <AppImage
                            src={group.avatarUrl}
                            alt={group.name}
                            className="h-12 w-12 shrink-0 rounded-xl border border-border object-cover"
                          />
                        ) : (
                          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-secondary text-base font-bold text-primary-active">
                            {group.name.charAt(0).toUpperCase()}
                          </span>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-base font-bold text-foreground truncate">
                              {group.name}
                            </p>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                group.isLocked
                                  ? 'bg-error/10 text-error'
                                  : 'bg-success/10 text-success'
                              }`}
                            >
                              {group.isLocked ? 'Đang tạm khóa' : 'Hoạt động'}
                            </span>
                          </div>
                          <p className="text-xs text-muted mt-0.5">
                            Người tạo:{' '}
                            <Link
                              to={getAdminUserDetailPath(group.creator.id)}
                              className="font-semibold text-primary hover:underline"
                            >
                              {group.creator.fullName}
                            </Link>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {group.isLocked ? (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => controller.handleOpenUnlockConfirm(group)}
                            className="h-8 px-3 text-xs"
                          >
                            <UnlockIcon className="w-3.5 h-3.5 text-success" />
                            <span>Mở khóa</span>
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => controller.handleOpenActionModal('lock', group)}
                            className="h-8 px-3 text-xs"
                          >
                            <LockIcon className="w-3.5 h-3.5 text-warning" />
                            <span>Tạm khóa</span>
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="danger"
                          onClick={() => controller.handleOpenActionModal('remove', group)}
                          className="h-8 px-3 text-xs"
                        >
                          <TrashIcon className="w-3.5 h-3.5" />
                          <span>Giải tán</span>
                        </Button>
                      </div>
                    </div>
                  </div>

                  {group.isLocked && group.lockedReason && (
                    <div className="rounded-xl border border-error/30 bg-error/10 p-3.5 text-xs text-error">
                      <strong>Lý do tạm khóa:</strong> {group.lockedReason}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                      Mô tả hội nhóm
                    </h3>
                    <p className="rounded-xl border border-border bg-background/50 p-3.5 text-sm text-foreground whitespace-pre-line">
                      {group.description || 'Chưa có mô tả.'}
                    </p>
                  </div>

                  {/* Điều chỉnh cấu hình nhanh */}
                  <div className="rounded-xl border border-border bg-background/40 p-4 space-y-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                      Điều chỉnh cấu hình nhóm
                    </h3>

                    <div className="grid sm:grid-cols-2 gap-3">
                      <div className="rounded-lg border border-border bg-card p-3 space-y-1.5">
                        <p className="text-xs font-semibold text-foreground">Quyền riêng tư</p>
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            variant={group.privacy === 'PUBLIC' ? 'primary' : 'outline'}
                            disabled={controller.isUpdatingSettings}
                            onClick={() =>
                              void controller.handleUpdateGroupSettings(group.id, {
                                privacy: 'PUBLIC',
                              })
                            }
                            className="h-8 flex-1 text-xs"
                          >
                            <GlobeIcon className="w-3.5 h-3.5" />
                            <span>Công khai</span>
                          </Button>
                          <Button
                            type="button"
                            variant={group.privacy === 'PRIVATE' ? 'primary' : 'outline'}
                            disabled={controller.isUpdatingSettings}
                            onClick={() =>
                              void controller.handleUpdateGroupSettings(group.id, {
                                privacy: 'PRIVATE',
                              })
                            }
                            className="h-8 flex-1 text-xs"
                          >
                            <LockIcon className="w-3.5 h-3.5" />
                            <span>Riêng tư</span>
                          </Button>
                        </div>
                      </div>

                      <div className="rounded-lg border border-border bg-card p-3 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold text-foreground">
                            Kiểm duyệt bài viết
                          </p>
                          <p className="text-[11px] text-muted">
                            {group.requirePostApproval ? 'Đang bật' : 'Đang tắt'}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant={group.requirePostApproval ? 'secondary' : 'outline'}
                          isLoading={controller.isUpdatingSettings}
                          onClick={() =>
                            void controller.handleUpdateGroupSettings(group.id, {
                              requirePostApproval: !group.requirePostApproval,
                            })
                          }
                          className="h-8 px-3 text-xs shrink-0"
                        >
                          {group.requirePostApproval ? 'Tắt kiểm duyệt' : 'Bật kiểm duyệt'}
                        </Button>
                      </div>
                    </div>
                  </div>

                  {group.joinQuestions.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                        Câu hỏi xét duyệt gia nhập ({group.joinQuestions.length})
                      </h3>
                      <ol className="space-y-1.5 rounded-xl border border-border bg-background/40 p-3.5 text-xs text-foreground list-decimal list-inside">
                        {group.joinQuestions.map((q) => (
                          <li key={q.id}>{q.question}</li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {group.rules.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                        Nội quy nhóm ({group.rules.length})
                      </h3>
                      <div className="space-y-2 rounded-xl border border-border bg-background/40 p-3.5 text-xs">
                        {group.rules.map((r, i) => (
                          <div key={r.id}>
                            <p className="font-semibold text-foreground">
                              {i + 1}. {r.title}
                            </p>
                            {r.description && <p className="text-muted">{r.description}</p>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {controller.detailTab === 'members' && (
                <div className="space-y-3">
                  {controller.isLoadingDetailMembers ? (
                    <LoadingState variant="skeleton-list" count={4} label="Đang tải thành viên..." />
                  ) : controller.detailMembers.length === 0 ? (
                    <EmptyState
                      compact
                      icon={<UsersIcon className="w-5 h-5" />}
                      title="Chưa có thành viên"
                      description="Danh sách thành viên trống."
                    />
                  ) : (
                    <div className="divide-y divide-border rounded-xl border border-border">
                      {controller.detailMembers.map((member) => (
                        <div
                          key={member.id}
                          className="flex items-center justify-between gap-3 px-4 py-2.5"
                        >
                          <Link
                            to={getAdminUserDetailPath(member.userId)}
                            className="flex items-center gap-2.5 min-w-0 hover:opacity-80"
                          >
                            {member.user.avatarUrl ? (
                              <AppImage
                                src={member.user.avatarUrl}
                                alt={member.user.fullName}
                                rounded
                                className="h-8 w-8 shrink-0 border border-border"
                              />
                            ) : (
                              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-secondary text-xs font-bold text-primary-active">
                                {member.user.fullName.charAt(0).toUpperCase()}
                              </span>
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-foreground">
                                {member.user.fullName}
                              </p>
                              <p className="truncate text-[11px] text-muted">
                                {member.user.email || ''}
                              </p>
                            </div>
                          </Link>

                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              member.role === 'OWNER'
                                ? 'bg-primary text-on-primary'
                                : member.role === 'ADMIN'
                                  ? 'bg-secondary text-primary-active'
                                  : 'bg-background text-muted border border-border'
                            }`}
                          >
                            {member.role === 'OWNER'
                              ? 'Quản trị chính'
                              : member.role === 'ADMIN'
                                ? 'Quản trị viên'
                                : 'Thành viên'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {controller.detailMembersMeta && controller.detailMembersMeta.totalPages > 1 && (
                    <div className="flex items-center justify-center gap-2 pt-1">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={!controller.detailMembersMeta.hasPrevPage}
                        onClick={() =>
                          controller.handleChangeDetailMembersPage(
                            controller.detailMembersPage - 1,
                          )
                        }
                        className="h-8 px-3 text-xs"
                      >
                        Trang trước
                      </Button>
                      <span className="text-xs text-muted tabular-nums">
                        {controller.detailMembersMeta.page} /{' '}
                        {controller.detailMembersMeta.totalPages}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={!controller.detailMembersMeta.hasNextPage}
                        onClick={() =>
                          controller.handleChangeDetailMembersPage(
                            controller.detailMembersPage + 1,
                          )
                        }
                        className="h-8 px-3 text-xs"
                      >
                        Trang sau
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {controller.detailTab === 'posts' && (
                <div className="space-y-3">
                  {controller.isLoadingDetailPosts ? (
                    <LoadingState variant="skeleton-cards" count={3} label="Đang tải bài viết nhóm..." />
                  ) : controller.detailPosts.length === 0 ? (
                    <EmptyState
                      compact
                      title="Chưa có bài viết nào trong nhóm"
                      description="Nhóm này chưa phát sinh bài đăng."
                    />
                  ) : (
                    <div className="space-y-2.5">
                      {controller.detailPosts.map((post) => (
                        <div
                          key={post.id}
                          className="rounded-xl border border-border bg-background/40 p-3.5 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <Link
                                to={getAdminUserDetailPath(post.author.id)}
                                className="text-xs font-semibold text-foreground hover:text-primary hover:underline truncate"
                              >
                                {post.author.fullName}
                              </Link>
                              <span className="text-[11px] text-muted">
                                · {formatRelativeTime(post.createdAt)}
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                  post.groupApprovalStatus === 'PENDING'
                                    ? 'bg-warning/10 text-warning'
                                    : 'bg-success/10 text-success'
                                }`}
                              >
                                {post.groupApprovalStatus === 'PENDING'
                                  ? 'Chờ duyệt nhóm'
                                  : 'Đã duyệt'}
                              </span>
                              <Button
                                type="button"
                                variant="outline"
                                isLoading={controller.isRemovingPost}
                                onClick={() => void controller.handleRemoveGroupPost(post.id)}
                                className="h-7 px-2.5 text-[11px] border-error/40 text-error hover:bg-error/10"
                              >
                                Gỡ bài
                              </Button>
                            </div>
                          </div>

                          <p className="text-xs text-foreground whitespace-pre-line line-clamp-3">
                            {post.content || '(Bài viết chỉ có tệp đính kèm)'}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {controller.detailPostsMeta && controller.detailPostsMeta.totalPages > 1 && (
                    <div className="flex items-center justify-center gap-2 pt-1">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={!controller.detailPostsMeta.hasPrevPage}
                        onClick={() =>
                          controller.handleChangeDetailPostsPage(
                            controller.detailPostsPage - 1,
                          )
                        }
                        className="h-8 px-3 text-xs"
                      >
                        Trang trước
                      </Button>
                      <span className="text-xs text-muted tabular-nums">
                        {controller.detailPostsMeta.page} /{' '}
                        {controller.detailPostsMeta.totalPages}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={!controller.detailPostsMeta.hasNextPage}
                        onClick={() =>
                          controller.handleChangeDetailPostsPage(
                            controller.detailPostsPage + 1,
                          )
                        }
                        className="h-8 px-3 text-xs"
                      >
                        Trang sau
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
