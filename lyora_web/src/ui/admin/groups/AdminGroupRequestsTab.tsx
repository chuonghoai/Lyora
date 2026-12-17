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
import { UsersIcon } from '../components/AdminIcons';
import type { AdminGroupDetailController } from './admin-group-detail.controller';

export interface AdminGroupRequestsTabProps {
  controller: AdminGroupDetailController;
}

export const AdminGroupRequestsTab: React.FC<AdminGroupRequestsTabProps> = ({
  controller,
}) => {
  const group = controller.group;
  if (!group) return null;

  const pendingRequestsCount = group.pendingRequestsCount ?? 0;

  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-foreground">
            Yêu cầu gia nhập đang chờ ({pendingRequestsCount})
          </h2>
          <p className="text-xs text-muted mt-0.5">
            Kiểm tra thông tin và câu trả lời xét duyệt trước khi chấp thuận thành viên mới.
          </p>
        </div>

        {controller.joinRequests.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={controller.isBulkRequestsBusy}
              onClick={controller.handleOpenRejectAllRequestsConfirm}
              className="h-8 px-3 text-xs border-error/40 text-error hover:bg-error/10"
            >
              Từ chối tất cả
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={controller.isBulkRequestsBusy}
              isLoading={controller.isApprovingAllRequests}
              onClick={controller.handleOpenApproveAllRequestsConfirm}
              className="h-8 px-3 text-xs"
            >
              Phê duyệt tất cả
            </Button>
          </div>
        )}
      </div>

      {controller.isLoadingRequests ? (
        <LoadingState
          variant="skeleton-list"
          count={3}
          label="Đang tải yêu cầu gia nhập..."
        />
      ) : controller.isRequestsError ? (
        <ErrorState
          compact
          title="Không thể tải yêu cầu gia nhập"
          description="Vui lòng thử lại sau."
          onRetry={controller.handleRetryRequests}
        />
      ) : controller.joinRequests.length === 0 ? (
        <EmptyState
          compact
          icon={<UsersIcon className="w-5 h-5" />}
          title="Không có yêu cầu gia nhập nào"
          description="Tất cả yêu cầu xin vào nhóm đã được xử lý."
        />
      ) : (
        <div className="space-y-3">
          {controller.joinRequests.map((req) => (
            <div
              key={req.id}
              className="rounded-xl border border-border bg-background/50 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Link
                  to={getAdminUserDetailPath(req.userId)}
                  className="flex items-center gap-3 min-w-0 hover:opacity-85"
                >
                  {req.user.avatarUrl ? (
                    <AppImage
                      src={req.user.avatarUrl}
                      alt={req.user.fullName}
                      rounded
                      className="h-10 w-10 shrink-0 border border-border"
                    />
                  ) : (
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-secondary text-xs font-bold text-primary-active">
                      {req.user.fullName.charAt(0).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">
                      {req.user.fullName}
                    </p>
                    <p className="text-[11px] text-muted">
                      {req.user.email ? `${req.user.email} · ` : ''}
                      Gửi {formatRelativeTime(req.createdAt)}
                    </p>
                  </div>
                </Link>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={controller.busyMemberId === req.id}
                    onClick={() => void controller.handleRejectRequest(req.id)}
                    className="h-8 px-3 text-xs border-error/40 text-error hover:bg-error/10"
                  >
                    Từ chối
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    isLoading={controller.busyMemberId === req.id}
                    onClick={() => void controller.handleApproveRequest(req.id)}
                    className="h-8 px-3 text-xs"
                  >
                    Phê duyệt
                  </Button>
                </div>
              </div>

              {req.joinAnswers.length > 0 && (
                <div className="rounded-xl border border-border bg-card p-3 space-y-2 text-xs">
                  <p className="font-semibold text-muted uppercase tracking-wide text-[11px]">
                    Câu trả lời xét duyệt
                  </p>
                  {req.joinAnswers.map((ans) => (
                    <div key={ans.questionId} className="space-y-0.5">
                      <p className="font-medium text-foreground">{ans.question}</p>
                      <p className="text-muted whitespace-pre-line">{ans.answer}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {controller.joinRequestsMeta && controller.joinRequestsMeta.totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-2 border-t border-border">
          <Button
            type="button"
            variant="outline"
            disabled={!controller.joinRequestsMeta.hasPrevPage}
            onClick={() =>
              controller.handleChangeRequestsPage(controller.requestsPage - 1)
            }
            className="h-8 px-3 text-xs"
          >
            Trang trước
          </Button>
          <span className="text-xs text-muted tabular-nums">
            Trang {controller.joinRequestsMeta.page} /{' '}
            {controller.joinRequestsMeta.totalPages}
          </span>
          <Button
            type="button"
            variant="outline"
            disabled={!controller.joinRequestsMeta.hasNextPage}
            onClick={() =>
              controller.handleChangeRequestsPage(controller.requestsPage + 1)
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
