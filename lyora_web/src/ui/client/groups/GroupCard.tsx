import React from 'react';
import { Link } from 'react-router-dom';
import { AppImage, Button } from '@/core';
import type { GroupSummary } from '@/features/groups';
import { getClientGroupDetailPath } from '@/routes/paths';
import {
  CheckIcon,
  ClockIcon,
  GlobeIcon,
  LockIcon,
  UsersIcon,
} from '../home/ClientIcons';

export interface GroupCardProps {
  group: GroupSummary;
  isBusy?: boolean;
  onJoinClick: (group: GroupSummary) => void;
  onCancelRequest: (groupId: string) => void;
  onRespondInvitation?: (groupId: string, action: 'ACCEPT' | 'DECLINE') => void;
}

function getJoinPolicyHint(group: GroupSummary): string {
  if (group.joinPolicy === 'OPEN') return 'Tự do gia nhập';
  if (group.joinPolicy === 'QUESTIONS_REQUIRED') return 'Trả lời câu hỏi xét duyệt';
  return 'Quản trị viên phê duyệt';
}

export const GroupCard: React.FC<GroupCardProps> = ({
  group,
  isBusy = false,
  onJoinClick,
  onCancelRequest,
  onRespondInvitation,
}) => {
  const detailPath = getClientGroupDetailPath(group.id);
  const membership = group.myMembership;
  const isMember = membership?.status === 'APPROVED';
  const isPending = membership?.status === 'PENDING';
  const isInvited = membership?.status === 'INVITED';
  const isAdmin =
    isMember && (membership?.role === 'OWNER' || membership?.role === 'ADMIN');

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition-colors hover:border-secondary-strong">
      <Link to={detailPath} className="block relative h-24 w-full bg-secondary/40 shrink-0">
        {group.coverUrl ? (
          <AppImage
            src={group.coverUrl}
            alt={group.name}
            className="h-full w-full rounded-none object-cover"
          />
        ) : (
          <div className="h-full w-full bg-secondary/50" />
        )}
        <span
          className={`absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold backdrop-blur-[2px] ${
            group.privacy === 'PRIVATE'
              ? 'border-warning/30 bg-card/95 text-warning'
              : 'border-border bg-card/95 text-foreground'
          }`}
        >
          {group.privacy === 'PRIVATE' ? (
            <>
              <LockIcon className="w-3 h-3" />
              <span>Riêng tư</span>
            </>
          ) : (
            <>
              <GlobeIcon className="w-3 h-3 text-primary" />
              <span>Công khai</span>
            </>
          )}
        </span>
      </Link>

      <div className="flex flex-1 flex-col p-4 pt-0">
        <div className="-mt-6 mb-2.5 flex items-end justify-between gap-2">
          <Link
            to={detailPath}
            className="relative z-10 inline-flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-card bg-secondary shadow-sm"
          >
            {group.avatarUrl ? (
              <AppImage
                src={group.avatarUrl}
                alt={group.name}
                className="h-full w-full rounded-none object-cover"
              />
            ) : (
              <span className="text-base font-bold text-primary-active">
                {group.name.charAt(0).toUpperCase()}
              </span>
            )}
          </Link>

          {group.isLocked && (
            <span className="rounded-full border border-error/30 bg-error/10 px-2 py-0.5 text-[11px] font-semibold text-error">
              Tạm khóa
            </span>
          )}
          {!group.isLocked && isAdmin && (
            <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-primary-active">
              Quản trị viên
            </span>
          )}
        </div>

        <Link
          to={detailPath}
          className="text-base font-bold text-foreground hover:text-primary hover:underline line-clamp-1"
        >
          {group.name}
        </Link>

        <p className="mt-1 text-xs text-muted line-clamp-2 min-h-[2rem]">
          {group.description || 'Không gian trao đổi và kết nối thành viên cùng sở thích.'}
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span className="inline-flex items-center gap-1 tabular-nums">
            <UsersIcon className="w-3.5 h-3.5 text-primary" />
            <span>{group.membersCount.toLocaleString('vi-VN')} thành viên</span>
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {group.postsCount.toLocaleString('vi-VN')} bài viết
          </span>
        </div>

        <p className="mt-1 text-[11px] text-muted">{getJoinPolicyHint(group)}</p>

        {isAdmin &&
          ((group.pendingRequestsCount ?? 0) > 0 || (group.pendingPostsCount ?? 0) > 0) && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {(group.pendingRequestsCount ?? 0) > 0 && (
                <Link
                  to={`${detailPath}?tab=requests`}
                  className="rounded-full border border-warning/30 bg-warning/10 px-2 py-0.5 text-[11px] font-semibold text-warning hover:bg-warning/20"
                >
                  {group.pendingRequestsCount} yêu cầu vào nhóm
                </Link>
              )}
              {(group.pendingPostsCount ?? 0) > 0 && (
                <Link
                  to={`${detailPath}?tab=pending-posts`}
                  className="rounded-full border border-warning/30 bg-warning/10 px-2 py-0.5 text-[11px] font-semibold text-warning hover:bg-warning/20"
                >
                  {group.pendingPostsCount} bài chờ duyệt
                </Link>
              )}
            </div>
          )}

        <div className="mt-4 pt-3 border-t border-border flex items-center gap-2">
          {isMember ? (
            <Link to={detailPath} className="w-full">
              <Button type="button" variant="secondary" className="w-full h-9 text-xs">
                <CheckIcon className="w-3.5 h-3.5" />
                <span>Truy cập nhóm</span>
              </Button>
            </Link>
          ) : isPending ? (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={isBusy}
                onClick={() => onCancelRequest(group.id)}
                className="flex-1 h-9 text-xs"
              >
                <ClockIcon className="w-3.5 h-3.5 text-warning" />
                <span>Hủy yêu cầu</span>
              </Button>
              <Link to={detailPath}>
                <Button type="button" variant="ghost" className="h-9 px-3 text-xs">
                  Xem
                </Button>
              </Link>
            </>
          ) : isInvited && onRespondInvitation ? (
            <>
              <Button
                type="button"
                variant="primary"
                disabled={isBusy || group.isLocked}
                onClick={() => onRespondInvitation(group.id, 'ACCEPT')}
                className="flex-1 h-9 text-xs"
              >
                Chấp nhận lời mời
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={isBusy}
                onClick={() => onRespondInvitation(group.id, 'DECLINE')}
                className="h-9 px-3 text-xs"
              >
                Từ chối
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="primary"
                isLoading={isBusy}
                disabled={group.isLocked}
                onClick={() => onJoinClick(group)}
                className="flex-1 h-9 text-xs"
              >
                {group.joinPolicy === 'OPEN' ? 'Tham gia nhóm' : 'Xin gia nhập'}
              </Button>
              <Link to={detailPath}>
                <Button type="button" variant="outline" className="h-9 px-3 text-xs">
                  Chi tiết
                </Button>
              </Link>
            </>
          )}
        </div>
      </div>
    </article>
  );
};
