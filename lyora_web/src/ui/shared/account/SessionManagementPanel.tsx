import React, { useState } from 'react';
import {
  Button,
  ConfirmModal,
  EmptyState,
  ErrorState,
  LoadingState,
  formatDateTime,
  formatRelativeTime,
  isApiError,
  toast,
} from '@/core';
import {
  useRevokeOtherSessionsMutation,
  useRevokeSessionMutation,
  useUserSessionsQuery,
  type UserSessionEndReason,
  type UserSessionItem,
} from '@/features/auth';

export interface SessionManagementPanelProps {
  enabled?: boolean;
}

function isMobileDevice(session: UserSessionItem): boolean {
  const combined = `${session.deviceLabel} ${session.os} ${session.userAgent ?? ''}`.toLowerCase();
  return (
    combined.includes('android') ||
    combined.includes('ios') ||
    combined.includes('iphone') ||
    combined.includes('ipad') ||
    combined.includes('mobile')
  );
}

const DeviceIcon: React.FC<{ mobile: boolean }> = ({ mobile }) =>
  mobile ? (
    <svg
      className="h-5 w-5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.8}
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M10.5 1.5H8.25A2.25 2.25 0 0 0 6 3.75v16.5a2.25 2.25 0 0 0 2.25 2.25h7.5A2.25 2.25 0 0 0 18 20.25V3.75a2.25 2.25 0 0 0-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 18.75h3"
      />
    </svg>
  ) : (
    <svg
      className="h-5 w-5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.8}
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 17.25v1.007a3 3 0 0 1-.879 2.122L7.5 21h9l-.621-.621A3 3 0 0 1 15 18.257V17.25m6-12V15a2.25 2.25 0 0 1-2.25 2.25H5.25A2.25 2.25 0 0 1 3 15V5.25m18 0A2.25 2.25 0 0 0 18.75 3H5.25A2.25 2.25 0 0 0 3 5.25m18 0V12a2.25 2.25 0 0 1-2.25 2.25H5.25A2.25 2.25 0 0 1 3 12V5.25"
      />
    </svg>
  );

const END_REASON_LABELS: Record<UserSessionEndReason, string> = {
  LOGOUT: 'Đã đăng xuất',
  REVOKED: 'Bị đăng xuất từ xa',
  EXPIRED: 'Đã hết hạn',
};

interface SessionRowProps {
  session: UserSessionItem;
  action?: React.ReactNode;
}

const SessionRow: React.FC<SessionRowProps> = ({ session, action }) => {
  const isEnded = session.status === 'ENDED';
  const title =
    session.deviceLabel?.trim() ||
    [session.browser, session.os].filter(Boolean).join(' • ') ||
    'Thiết bị không xác định';
  const subtitle = [
    session.browser && !title.includes(session.browser) ? session.browser : null,
    session.os && !title.includes(session.os) ? session.os : null,
    session.ipMasked ? `IP ${session.ipMasked}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <li
      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-3.5 ${
        session.isCurrent
          ? 'border-primary/30 bg-secondary/35'
          : isEnded
            ? 'border-border bg-background/60'
            : 'border-border bg-card'
      }`}
    >
      <div className="flex items-start gap-3 min-w-0">
        <span
          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
            session.isCurrent ? 'bg-secondary text-primary' : 'bg-background text-muted'
          }`}
        >
          <DeviceIcon mobile={isMobileDevice(session)} />
        </span>

        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p
              className={`text-sm font-semibold truncate ${isEnded ? 'text-muted' : 'text-foreground'}`}
            >
              {title}
            </p>
            {isEnded ? (
              <span className="rounded-full border border-border bg-card px-2 py-0.5 text-xs font-medium text-muted">
                {END_REASON_LABELS[session.endReason ?? 'EXPIRED']}
              </span>
            ) : (
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${
                  session.isCurrent
                    ? 'border-primary/30 bg-secondary text-primary-active'
                    : 'border-success/30 bg-success/10 text-success'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${session.isCurrent ? 'bg-primary' : 'bg-success'}`}
                  aria-hidden="true"
                />
                {session.isCurrent ? 'Phiên hiện tại' : 'Đang hoạt động'}
              </span>
            )}
          </div>

          {subtitle && <p className="text-xs text-muted truncate">{subtitle}</p>}

          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted">
            {session.createdAt && (
              <span>Đăng nhập lúc: {formatDateTime(session.createdAt)}</span>
            )}
            {isEnded
              ? session.endedAt && <span>Kết thúc lúc: {formatDateTime(session.endedAt)}</span>
              : !session.isCurrent &&
                session.lastActiveAt && (
                  <span title={formatDateTime(session.lastActiveAt)}>
                    Truy cập gần nhất: {formatRelativeTime(session.lastActiveAt)}
                  </span>
                )}
          </div>
        </div>
      </div>

      {action && <div className="shrink-0 flex justify-end">{action}</div>}
    </li>
  );
};

export const SessionManagementPanel: React.FC<SessionManagementPanelProps> = ({
  enabled = true,
}) => {
  const sessionsQuery = useUserSessionsQuery(enabled);
  const revokeSessionMutation = useRevokeSessionMutation();
  const revokeOtherMutation = useRevokeOtherSessionsMutation();

  const [sessionToRevoke, setSessionToRevoke] = useState<UserSessionItem | null>(null);
  const [confirmRevokeAllOpen, setConfirmRevokeAllOpen] = useState(false);

  const sessions = sessionsQuery.data ?? [];
  const currentSessions = sessions.filter((item) => item.isCurrent);
  const otherSessions = sessions.filter((item) => !item.isCurrent && item.status !== 'ENDED');
  const endedSessions = sessions.filter((item) => item.status === 'ENDED');
  const otherSessionsCount = otherSessions.length;

  const handleConfirmRevokeSingle = async () => {
    if (!sessionToRevoke) return;
    try {
      await revokeSessionMutation.mutateAsync(sessionToRevoke.sessionId);
      toast.success('Đã đăng xuất khỏi thiết bị đã chọn.');
      setSessionToRevoke(null);
    } catch (error) {
      const message = isApiError(error)
        ? error.message || 'Không thể đăng xuất phiên này.'
        : 'Không thể đăng xuất phiên này. Vui lòng thử lại.';
      toast.error(message);
    }
  };

  const handleConfirmRevokeOthers = async () => {
    try {
      const result = await revokeOtherMutation.mutateAsync();
      toast.success(
        result.revokedCount > 0
          ? `Đã đăng xuất khỏi ${result.revokedCount} thiết bị khác.`
          : 'Không có thiết bị khác nào đang đăng nhập.',
      );
      setConfirmRevokeAllOpen(false);
    } catch (error) {
      const message = isApiError(error)
        ? error.message || 'Không thể đăng xuất các thiết bị khác.'
        : 'Không thể đăng xuất các thiết bị khác. Vui lòng thử lại.';
      toast.error(message);
    }
  };

  if (sessionsQuery.isLoading) {
    return (
      <LoadingState
        variant="skeleton-list"
        count={3}
        label="Đang tải danh sách phiên đăng nhập..."
      />
    );
  }

  if (sessionsQuery.isError) {
    const errorMessage = isApiError(sessionsQuery.error)
      ? sessionsQuery.error.message
      : undefined;
    return (
      <ErrorState
        compact
        title="Không thể tải phiên đăng nhập"
        description={
          errorMessage || 'Đã xảy ra sự cố khi lấy danh sách thiết bị đang hoạt động.'
        }
        onRetry={() => void sessionsQuery.refetch()}
        isRetrying={sessionsQuery.isFetching}
      />
    );
  }

  if (sessions.length === 0) {
    return (
      <EmptyState
        compact
        title="Chưa có phiên đăng nhập nào"
        description="Các thiết bị đang đăng nhập vào tài khoản của bạn sẽ hiển thị tại đây."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">
          Đang có{' '}
          <span className="font-semibold text-foreground tabular-nums">
            {currentSessions.length + otherSessionsCount}
          </span>{' '}
          phiên đăng nhập hoạt động.
        </p>

        {otherSessionsCount > 0 && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setConfirmRevokeAllOpen(true)}
            disabled={revokeOtherMutation.isPending}
            className="text-error border-error/30 hover:bg-error/10"
          >
            Đăng xuất tất cả thiết bị khác
          </Button>
        )}
      </div>

      {currentSessions.length > 0 && (
        <section className="space-y-2.5">
          <h3 className="text-sm font-semibold text-foreground">Phiên hiện tại</h3>
          <ul className="space-y-2.5">
            {currentSessions.map((session) => (
              <SessionRow key={session.sessionId} session={session} />
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-2.5">
        <h3 className="text-sm font-semibold text-foreground">
          Đang hoạt động trên thiết bị khác{' '}
          <span className="font-normal text-muted tabular-nums">({otherSessionsCount})</span>
        </h3>
        {otherSessionsCount === 0 ? (
          <p className="text-xs text-muted">Không có thiết bị nào khác đang đăng nhập.</p>
        ) : (
          <ul className="space-y-2.5">
            {otherSessions.map((session) => (
              <SessionRow
                key={session.sessionId}
                session={session}
                action={
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setSessionToRevoke(session)}
                    disabled={revokeSessionMutation.isPending || revokeOtherMutation.isPending}
                    isLoading={
                      revokeSessionMutation.isPending &&
                      revokeSessionMutation.variables === session.sessionId
                    }
                    className="px-3 py-1.5 text-xs"
                  >
                    Đăng xuất
                  </Button>
                }
              />
            ))}
          </ul>
        )}
      </section>

      {endedSessions.length > 0 && (
        <section className="space-y-2.5">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Lịch sử phiên{' '}
              <span className="font-normal text-muted tabular-nums">({endedSessions.length})</span>
            </h3>
            <p className="text-xs text-muted">
              Tối đa 20 phiên đã kết thúc gần nhất trong vòng 30 ngày.
            </p>
          </div>
          <ul className="space-y-2.5">
            {endedSessions.map((session) => (
              <SessionRow key={session.sessionId} session={session} />
            ))}
          </ul>
        </section>
      )}

      <ConfirmModal
        isOpen={Boolean(sessionToRevoke)}
        title="Đăng xuất thiết bị này?"
        description={
          sessionToRevoke
            ? `Phiên đăng nhập trên "${sessionToRevoke.deviceLabel || 'thiết bị đã chọn'}" sẽ bị kết thúc ngay lập tức.`
            : ''
        }
        confirmLabel="Đăng xuất"
        cancelLabel="Hủy"
        variant="danger"
        isLoading={revokeSessionMutation.isPending}
        onConfirm={() => void handleConfirmRevokeSingle()}
        onCancel={() => setSessionToRevoke(null)}
      />

      <ConfirmModal
        isOpen={confirmRevokeAllOpen}
        title="Đăng xuất tất cả thiết bị khác?"
        description={`Thao tác này sẽ kết thúc ${otherSessionsCount} phiên đăng nhập trên các thiết bị khác. Phiên hiện tại của bạn vẫn được giữ nguyên.`}
        confirmLabel="Đăng xuất tất cả"
        cancelLabel="Hủy"
        variant="danger"
        isLoading={revokeOtherMutation.isPending}
        onConfirm={() => void handleConfirmRevokeOthers()}
        onCancel={() => setConfirmRevokeAllOpen(false)}
      />
    </div>
  );
};
