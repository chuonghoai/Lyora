import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AppImage,
  Button,
  EmptyState,
  ErrorState,
  formatDate,
  Input,
  LoadingSpinner,
  LoadingState,
} from '@/core';
import { useGroupsQuery } from '@/features/groups';
import { useTrendingHashtagsQuery } from '@/features/hashtags';
import { getClientGroupDetailPath, getClientHashtagPath, getClientProfilePath, ROUTES } from '@/routes/paths';
import {
  AvatarViolationButton,
  ViolationDetailModal,
  type ViolationModalTarget,
} from '@/ui/shared/ViolationIndicators';
import { BlockUserFlowModals } from '@/ui/shared/BlockUserFlowModals';
import { useHomeController } from './home.controller';
import { PostComposer } from './PostComposer';
import { PostCard } from './PostCard';
import { PostDetailModal } from './PostDetailModal';
import { PostEditModal } from './PostEditModal';
import { PostReactionsModal } from './PostReactionsModal';
import { PostSharesModal } from './PostSharesModal';
import { SharePostModal } from './SharePostModal';
import { AllFriendsModal } from './AllFriendsModal';
import { HomeFriendSuggestionsCard } from './HomeFriendSuggestionsCard';
import { MediaLightboxModal } from './MediaLightboxModal';
import { PostAppealModal } from '../profile/PostAppealModal';
import {
  CalendarIcon,
  ChatBubbleOutlineIcon,
  EditIcon,
  GlobeIcon,
  GroupsCommunityIcon,
  ICON_SCALE_ANIMATION,
  LockIcon,
  MailIcon,
  MapPinIcon,
  PhoneIcon,
  UsersIcon,
} from './ClientIcons';

const PostSkeletonCard: React.FC = () => (
  <div className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-4">
    <div className="flex items-center gap-3">
      <div className="h-10 w-10 rounded-full bg-secondary/50 animate-pulse" />
      <div className="space-y-2 flex-1">
        <div className="h-3.5 w-36 rounded-lg bg-secondary/50 animate-pulse" />
        <div className="h-3 w-24 rounded-lg bg-border/70 animate-pulse" />
      </div>
    </div>
    <div className="space-y-2">
      <div className="h-3.5 w-full rounded-lg bg-border/70 animate-pulse" />
      <div className="h-3.5 w-5/6 rounded-lg bg-border/70 animate-pulse" />
    </div>
    <div className="h-52 w-full rounded-xl bg-secondary/40 animate-pulse" />
  </div>
);

const TrendingRankBadge: React.FC<{ index: number }> = ({ index }) => {
  if (index === 0) {
    return (
      <span
        aria-label="Hạng 1"
        title="Hạng 1"
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-warning/40 bg-warning/15"
      >
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" aria-hidden="true">
          <path d="M5 17L3.5 8.5L8.5 11.5L12 5.5L15.5 11.5L20.5 8.5L19 17H5Z" fill="#EAB308" stroke="#CA8A04" strokeWidth="1.4" strokeLinejoin="round" />
          <rect x="5" y="18.5" width="14" height="2" rx="1" fill="#CA8A04" />
        </svg>
      </span>
    );
  }
  if (index === 1) {
    return (
      <span
        aria-label="Hạng 2"
        title="Hạng 2"
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border bg-card"
      >
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" aria-hidden="true">
          <circle cx="12" cy="14" r="6" fill="#CBD5E1" stroke="#64748B" strokeWidth="1.5" />
          <path d="M9 3H15L13.5 8.5H10.5L9 3Z" fill="#94A3B8" />
          <text x="12" y="16.8" textAnchor="middle" fontSize="8" fontWeight="700" fill="#334155">2</text>
        </svg>
      </span>
    );
  }
  if (index === 2) {
    return (
      <span
        aria-label="Hạng 3"
        title="Hạng 3"
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-warning/30 bg-warning/10"
      >
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" aria-hidden="true">
          <circle cx="12" cy="14" r="6" fill="#F59E0B" stroke="#B45309" strokeWidth="1.5" />
          <path d="M9 3H15L13.5 8.5H10.5L9 3Z" fill="#D97706" />
          <text x="12" y="16.8" textAnchor="middle" fontSize="8" fontWeight="700" fill="#78350F">3</text>
        </svg>
      </span>
    );
  }
  return (
    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center text-xs font-bold text-muted tabular-nums">
      #{index + 1}
    </span>
  );
};

export default function HomeView(): React.ReactElement {
  const controller = useHomeController();
  const trendingHashtagsQuery = useTrendingHashtagsQuery(6);
  const joinedGroupsQuery = useGroupsQuery(
    { scope: 'joined', limit: 4 },
    { enabled: controller.isAuthenticated },
  );
  const joinedGroups = joinedGroupsQuery.data?.items ?? [];
  const [violationModalTarget, setViolationModalTarget] =
    useState<ViolationModalTarget | null>(null);
  const profileUser = controller.profileUser;
  const displayName = profileUser?.fullName?.trim() || 'Thành viên Lyora';
  const initials = displayName.charAt(0).toUpperCase();

  return (
    <div className="lg:grid lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[280px_minmax(0,1fr)_280px] lg:gap-6 items-start">
      {/* CỘT TRÁI: Hồ sơ & Thông tin cá nhân (hoặc lời mời tham gia cho khách) */}
      <aside className="hidden lg:block sticky top-20 space-y-4">
        {!controller.isAuthenticated ? (
          <div className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-4">
            <div className="space-y-1.5">
              <h2 className="text-base font-bold text-foreground">
                Tham gia {controller.appTitle}
              </h2>
              <p className="text-xs text-muted leading-relaxed">
                Đăng nhập để chia sẻ bài viết, bày tỏ cảm xúc, bình luận, nhắn tin và kết nối cùng bạn bè trong cộng đồng.
              </p>
            </div>
            <div className="space-y-2">
              <Button
                type="button"
                variant="primary"
                onClick={controller.handleNavigateRegister}
                className="w-full text-xs"
              >
                Tạo tài khoản mới
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={controller.handleNavigateLogin}
                className="w-full text-xs"
              >
                Đăng nhập
              </Button>
            </div>
          </div>
        ) : (
        <>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-3.5">
          <div className="flex items-center gap-3">
            <div className="relative shrink-0">
              <Link
                to={getClientProfilePath(profileUser?.id)}
                className="block rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                {profileUser?.avatarUrl ? (
                  <AppImage
                    src={profileUser.avatarUrl}
                    alt={displayName}
                    rounded
                    className={`h-14 w-14 shrink-0 ${
                      profileUser.avatarViolation
                        ? 'border border-error ring-2 ring-error ring-offset-1 ring-offset-card'
                        : 'border border-border'
                    }`}
                  />
                ) : (
                  <span
                    className={`grid h-14 w-14 shrink-0 place-items-center rounded-full bg-secondary text-lg font-bold text-primary-active ${
                      profileUser?.avatarViolation
                        ? 'border border-error ring-2 ring-error ring-offset-1 ring-offset-card'
                        : 'border border-border'
                    }`}
                  >
                    {initials}
                  </span>
                )}
              </Link>
              {profileUser?.avatarViolation && (
                <AvatarViolationButton
                  size="md"
                  onClick={() =>
                    setViolationModalTarget({
                      kind: 'AVATAR',
                      subjectName: displayName,
                      reason: profileUser.avatarViolation!.reason,
                      flaggedAt: profileUser.avatarViolation!.flaggedAt,
                      evidenceUrl:
                        profileUser.avatarViolation!.evidenceUrl ??
                        profileUser.avatarUrl ??
                        null,
                    })
                  }
                />
              )}
            </div>
            <Link
              to={getClientProfilePath(profileUser?.id)}
              className="group min-w-0 flex-1 rounded-lg p-1 -m-1 hover:bg-background/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <p className="text-sm font-bold text-foreground group-hover:text-primary group-hover:underline truncate">
                {displayName}
              </p>
              <p className="text-xs text-muted truncate">{profileUser?.email}</p>
              <span className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-medium text-success">
                <span className="h-1.5 w-1.5 rounded-full bg-success" />
                Đang hoạt động
              </span>
            </Link>
          </div>

          {profileUser?.bio && (
            <p className="text-xs text-muted leading-relaxed border-t border-border pt-2.5">
              {profileUser.bio}
            </p>
          )}

          <div className="grid grid-cols-2 gap-1.5 pt-2.5 border-t border-border text-center">
            <div className="rounded-xl bg-background px-1.5 py-2">
              <p className="text-sm font-bold text-foreground tabular-nums">
                {controller.totalItems}
              </p>
              <p className="text-[11px] text-muted">Bài viết</p>
            </div>
            <div className="rounded-xl bg-background px-1.5 py-2">
              <p className="text-sm font-bold text-foreground tabular-nums">
                {controller.friends.length}
              </p>
              <p className="text-[11px] text-muted">Bạn bè</p>
            </div>
          </div>

          <Link
            to={getClientProfilePath(profileUser?.id)}
            className="block w-full rounded-xl border border-border bg-background py-2 text-center text-xs font-semibold text-primary hover:bg-secondary/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            Mở trang cá nhân
          </Link>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wide text-foreground">
              Thông tin cá nhân
            </h2>
            {!controller.isEditingProfile && (
              <button
                type="button"
                onClick={controller.handleStartEditProfile}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-primary hover:bg-secondary/60 transition-colors cursor-pointer"
              >
                <EditIcon className="w-3.5 h-3.5" />
                <span>Chỉnh sửa</span>
              </button>
            )}
          </div>

          {!controller.isEditingProfile ? (
            <ul className="space-y-2.5 text-xs">
              <li className="flex items-start gap-2.5">
                <MailIcon className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-[11px] text-muted">Email</p>
                  <p className="font-medium text-foreground break-all">
                    {profileUser?.email || 'Chưa cập nhật'}
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-2.5">
                <PhoneIcon className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-[11px] text-muted">Số điện thoại</p>
                  <p className="font-medium text-foreground tabular-nums">
                    {profileUser?.phoneNumber || 'Chưa cập nhật'}
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-2.5">
                <MapPinIcon className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-[11px] text-muted">Khu vực</p>
                  <p className="font-medium text-foreground">
                    {profileUser?.location || 'Chưa cập nhật'}
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-2.5">
                <CalendarIcon className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-[11px] text-muted">Tham gia Lyora</p>
                  <p className="font-medium text-foreground">
                    {profileUser?.createdAt
                      ? formatDate(profileUser.createdAt)
                      : 'Thành viên cộng đồng'}
                  </p>
                </div>
              </li>

              <li className="pt-2 border-t border-border flex items-center justify-between text-[11px]">
                <span className="text-muted">Trạng thái tài khoản</span>
                <span
                  className={`rounded-full px-2 py-0.5 font-semibold ${
                    profileUser?.isActive === false
                      ? 'bg-error/10 text-error'
                      : 'bg-success/10 text-success'
                  }`}
                >
                  {profileUser?.isActive === false ? 'Tạm khóa' : 'Đã xác thực'}
                </span>
              </li>
            </ul>
          ) : (
            <form onSubmit={(e) => void controller.handleSaveProfile(e)} className="space-y-2.5">
              {controller.profileFormError && (
                <p role="alert" className="rounded-lg bg-error/10 px-2.5 py-1.5 text-xs text-error">
                  {controller.profileFormError}
                </p>
              )}

              <Input
                label="Họ và tên"
                name="fullName"
                value={controller.profileForm.fullName}
                onChange={controller.handleProfileFormChange}
                placeholder="Nhập họ và tên"
              />

              <Input
                label="Số điện thoại"
                name="phoneNumber"
                value={controller.profileForm.phoneNumber}
                onChange={controller.handleProfileFormChange}
                placeholder="Ví dụ: 0908123456"
              />

              <Input
                label="Khu vực"
                name="location"
                value={controller.profileForm.location}
                onChange={controller.handleProfileFormChange}
                placeholder="Ví dụ: TP. Hồ Chí Minh"
              />

              <div className="flex flex-col gap-1.5">
                <label htmlFor="profile-bio-input" className="text-sm font-medium text-foreground">
                  Giới thiệu
                </label>
                <textarea
                  id="profile-bio-input"
                  name="bio"
                  rows={2}
                  value={controller.profileForm.bio}
                  onChange={controller.handleProfileFormChange}
                  placeholder="Mô tả ngắn về bạn..."
                  className="w-full resize-y rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={controller.handleCancelEditProfile}
                  className="h-8 px-3 py-1 text-xs"
                >
                  Hủy
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={controller.isUpdatingProfile}
                  className="h-8 px-3 py-1 text-xs"
                >
                  Lưu
                </Button>
              </div>
            </form>
          )}
        </div>

        {/* Khối Hội nhóm của bạn */}
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wide text-foreground">
              Hội nhóm của bạn
            </h2>
            <Link
              to={ROUTES.CLIENT.GROUPS}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Xem tất cả
            </Link>
          </div>
          {joinedGroups.length === 0 ? (
            <div className="space-y-2">
              <p className="text-xs text-muted">
                Tham gia các hội nhóm cùng sở thích để cập nhật bài viết ngay trên bảng tin.
              </p>
              <Link
                to={`${ROUTES.CLIENT.GROUPS}?tab=discover`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-secondary px-2.5 py-1.5 text-xs font-semibold text-primary-active hover:bg-secondary-strong/50"
              >
                <GroupsCommunityIcon className="w-3.5 h-3.5" />
                <span>Khám phá hội nhóm</span>
              </Link>
            </div>
          ) : (
            <ul className="space-y-1.5">
              {joinedGroups.map((group) => (
                <li key={group.id}>
                  <Link
                    to={getClientGroupDetailPath(group.id)}
                    className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 hover:bg-background transition-colors"
                  >
                    {group.avatarUrl ? (
                      <AppImage
                        src={group.avatarUrl}
                        alt={group.name}
                        className="h-8 w-8 rounded-lg border border-border object-cover shrink-0"
                      />
                    ) : (
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-secondary text-xs font-bold text-primary-active">
                        {group.name.charAt(0).toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-foreground">
                        {group.name}
                      </p>
                      <p className="truncate text-[11px] text-muted tabular-nums">
                        {group.membersCount.toLocaleString('vi-VN')} thành viên
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
        </>
        )}
      </aside>

      {/* CỘT GIỮA: Bảng tin */}
      <div className="w-full lg:px-4 xl:px-8 2xl:px-12">
        <div className="mx-auto w-full max-w-5xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h1 className="text-lg sm:text-xl font-bold text-foreground tracking-tight">
              Bảng tin cộng đồng
            </h1>

            {controller.isAuthenticated && (
            <div className="hidden lg:flex items-center gap-1.5">
              {(['ALL', 'PUBLIC', 'FRIENDS', 'PRIVATE'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => controller.handleSelectVisibilityFilter(opt)}
                  className={`rounded-full px-3 py-1 text-xs font-medium border transition-colors cursor-pointer ${
                    controller.visibilityFilter === opt
                      ? 'border-primary bg-secondary text-primary-active font-semibold'
                      : 'border-border bg-card text-muted hover:text-foreground'
                  }`}
                >
                  {opt === 'ALL'
                    ? 'Tất cả'
                    : opt === 'PUBLIC'
                      ? 'Công khai'
                      : opt === 'FRIENDS'
                        ? 'Bạn bè'
                        : 'Riêng tư'}
                </button>
              ))}
            </div>
            )}
          </div>

          {/* Filter Visibility trên Mobile/Tablet */}
          {controller.isAuthenticated && (
          <div className="flex lg:hidden items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => controller.handleSelectVisibilityFilter('ALL')}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                controller.visibilityFilter === 'ALL'
                  ? 'border-primary bg-secondary text-primary-active font-semibold'
                  : 'border-border bg-card text-muted'
              }`}
            >
              Tất cả
            </button>
            <button
              type="button"
              onClick={() => controller.handleSelectVisibilityFilter('PUBLIC')}
              className={`shrink-0 inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                controller.visibilityFilter === 'PUBLIC'
                  ? 'border-primary bg-secondary text-primary-active font-semibold'
                  : 'border-border bg-card text-muted'
              }`}
            >
              <GlobeIcon className="w-3.5 h-3.5" />
              <span>Công khai</span>
            </button>
            <button
              type="button"
              onClick={() => controller.handleSelectVisibilityFilter('FRIENDS')}
              className={`shrink-0 inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                controller.visibilityFilter === 'FRIENDS'
                  ? 'border-primary bg-secondary text-primary-active font-semibold'
                  : 'border-border bg-card text-muted'
              }`}
            >
              <UsersIcon className="w-3.5 h-3.5" />
              <span>Bạn bè</span>
            </button>
            <button
              type="button"
              onClick={() => controller.handleSelectVisibilityFilter('PRIVATE')}
              className={`shrink-0 inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                controller.visibilityFilter === 'PRIVATE'
                  ? 'border-primary bg-secondary text-primary-active font-semibold'
                  : 'border-border bg-card text-muted'
              }`}
            >
              <LockIcon className="w-3.5 h-3.5" />
              <span>Riêng tư</span>
            </button>
          </div>
          )}

          {controller.isAuthenticated && <PostComposer controller={controller} />}

          {controller.isFeedLoading ? (
            <div className="space-y-4" aria-label="Đang tải bảng tin">
              <PostSkeletonCard />
              <PostSkeletonCard />
              <PostSkeletonCard />
            </div>
          ) : controller.isFeedError ? (
            <ErrorState
              title="Không thể tải danh sách bài viết"
              description="Vui lòng kiểm tra kết nối máy chủ hoặc thử tải lại bảng tin."
              onRetry={() => void controller.handleRefreshFeed()}
              isRetrying={controller.isFeedRefetching}
            />
          ) : controller.posts.length === 0 ? (
            controller.visibilityFilter !== 'ALL' ? (
              <EmptyState
                title="Không có bài viết phù hợp bộ lọc"
                description="Hiện chưa có bài viết nào ở chế độ hiển thị bạn vừa chọn."
                action={{
                  label: 'Xem tất cả bài viết',
                  onClick: controller.handleClearFilters,
                  variant: 'secondary',
                }}
              />
            ) : (
              <EmptyState
                title="Chưa có bài viết nào hiển thị"
                description={
                  controller.isAuthenticated
                    ? 'Hãy là người đầu tiên chia sẻ một khoảnh khắc mới lên cộng đồng Lyora.'
                    : 'Hiện chưa có bài viết công khai nào. Đăng nhập để khám phá thêm nội dung từ cộng đồng.'
                }
                action={
                  controller.isAuthenticated
                    ? {
                        label: 'Viết bài đầu tiên',
                        onClick: controller.handleExpandComposer,
                        variant: 'primary',
                      }
                    : {
                        label: 'Đăng nhập',
                        onClick: controller.handleNavigateLogin,
                        variant: 'primary',
                      }
                }
              />
            )
          ) : (
            <div className="space-y-4">
              {controller.posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  controller={controller}
                  onOpenAppealModal={controller.handleOpenAppealModal}
                />
              ))}

              <div ref={controller.loadMoreSentinelRef} className="py-4 text-center">
                {controller.isFetchingNextPage ? (
                  <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-xs font-medium text-muted shadow-sm">
                    <LoadingSpinner size="sm" />
                    <span>Đang tải thêm bài viết...</span>
                  </div>
                ) : controller.isFetchNextPageError ? (
                  <div className="inline-flex flex-col items-center gap-2">
                    <p className="text-xs text-error">Không thể tải thêm bài viết.</p>
                    <Button variant="outline" onClick={controller.handleLoadMore} className="text-xs">
                      Thử tải lại
                    </Button>
                  </div>
                ) : controller.hasNextPage ? (
                  <Button variant="outline" onClick={controller.handleLoadMore} className="text-xs">
                    Tải thêm bài viết
                  </Button>
                ) : controller.posts.length > 5 ? (
                  <p className="text-xs text-muted">
                    Bạn đã xem hết tất cả bài viết hiện có.
                  </p>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* CỘT PHẢI: Chủ đề nổi bật, Danh sách bạn bè & Gợi ý kết bạn.
          Vùng cuộn riêng (ẩn thanh cuộn), độc lập với bảng tin; -mx-2/px-2 để không cắt bóng đổ của thẻ. */}
      <aside
        aria-label="Khám phá và bạn bè"
        className="hidden xl:block sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden -mx-2 px-2 pb-1 space-y-4"
      >
        {(trendingHashtagsQuery.isLoading ||
          (trendingHashtagsQuery.data?.length ?? 0) > 0) && (
          <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-3">
            <h2 className="text-sm font-semibold text-foreground">
              Chủ đề nổi bật
            </h2>
            {trendingHashtagsQuery.isLoading ? (
              <LoadingState
                variant="skeleton-list"
                count={3}
                label="Đang tải chủ đề nổi bật..."
              />
            ) : (
              <ul className="space-y-1.5">
                {(trendingHashtagsQuery.data ?? []).map((tag, index) => {
                  const rowToneClass =
                    index === 0
                      ? 'border-warning/30 bg-warning/10 hover:bg-warning/15'
                      : index === 1
                        ? 'border-border bg-background hover:bg-secondary/40'
                        : index === 2
                          ? 'border-warning/20 bg-warning/5 hover:bg-warning/10'
                          : 'border-transparent hover:bg-background';
                  return (
                    <li key={tag.id}>
                      <Link
                        to={getClientHashtagPath(tag.name)}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition-colors ${rowToneClass}`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <TrendingRankBadge index={index} />
                          <span className="truncate text-xs font-semibold text-primary">
                            #{tag.name}
                          </span>
                          {tag.isFeatured && (
                            <span className="shrink-0 rounded-full bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-primary-active">
                              Nổi bật
                            </span>
                          )}
                        </span>
                        <span className="shrink-0 text-[11px] text-muted tabular-nums">
                          {tag.postsCount.toLocaleString('vi-VN')} bài viết
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {controller.isAuthenticated && (
          <>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <h2 className="text-sm font-semibold text-foreground truncate">Danh sách bạn bè</h2>
              {!controller.isFriendsLoading && !controller.isFriendsError && (
                <span className="text-xs text-muted tabular-nums">({controller.friends.length})</span>
              )}
            </div>
            {controller.friends.length > 0 && (
              <button
                type="button"
                onClick={controller.handleOpenAllFriendsModal}
                className="shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold text-primary hover:bg-secondary/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                Tất cả
              </button>
            )}
          </div>

          {controller.isFriendsLoading ? (
            <LoadingState variant="skeleton-list" count={3} label="Đang tải bạn bè..." />
          ) : controller.isFriendsError ? (
            <ErrorState
              compact
              title="Không thể tải danh sách bạn bè"
              description="Vui lòng thử lại."
              onRetry={controller.handleRetryFriends}
            />
          ) : controller.friends.length === 0 ? (
            <EmptyState
              compact
              icon={<UsersIcon className="w-5 h-5" />}
              title="Chưa có bạn bè"
              description="Kết nối thêm bạn bè để dễ dàng trò chuyện và chia sẻ bài viết."
              action={{
                label: 'Tìm bạn bè',
                onClick: controller.handleOpenFriendsPage,
                variant: 'outline',
              }}
              className="border-none"
            />
          ) : (
            <ul className="space-y-1.5">
              {controller.friends.map((friend) => {
                const friendInitial = friend.fullName.charAt(0).toUpperCase();
                return (
                  <li key={friend.id}>
                    <div className="w-full flex items-center justify-between gap-2.5 rounded-xl px-2 py-1.5 hover:bg-background transition-colors">
                      <button
                        type="button"
                        onClick={() => controller.handleOpenUserProfile(friend.id)}
                        title={`Xem hồ sơ của ${friend.fullName}`}
                        className="group flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        <span className="relative shrink-0">
                          {friend.avatarUrl ? (
                            <AppImage
                              src={friend.avatarUrl}
                              alt={friend.fullName}
                              rounded
                              className="h-9 w-9 border border-border"
                            />
                          ) : (
                            <span className="grid h-9 w-9 place-items-center rounded-full bg-secondary text-xs font-bold text-primary-active">
                              {friendInitial}
                            </span>
                          )}
                          {friend.isOnline && (
                            <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-success ring-2 ring-card" />
                          )}
                        </span>
                        <span className="text-xs font-semibold text-foreground group-hover:text-primary group-hover:underline truncate">
                          {friend.fullName}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={controller.isCreatingDirectChat}
                        onClick={() => void controller.handleOpenChatWithFriend(friend.id)}
                        aria-label={`Nhắn tin với ${friend.fullName}`}
                        title={`Nhắn tin với ${friend.fullName}`}
                        className="group inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-transparent border-0 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        <ChatBubbleOutlineIcon
                          className={`w-5 h-5 text-primary group-hover:text-primary-hover ${ICON_SCALE_ANIMATION}`}
                        />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <HomeFriendSuggestionsCard controller={controller} />
          </>
        )}

        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-1.5">
          <h2 className="text-xs font-semibold text-foreground">Không gian cộng đồng văn minh</h2>
          <p className="text-xs text-muted leading-relaxed">
            Hãy chia sẻ nội dung tích cực, tôn trọng quyền riêng tư và tương tác lành mạnh cùng bạn bè trên Lyora.
          </p>
        </div>
      </aside>

      <PostDetailModal controller={controller} />
      <PostEditModal
        post={controller.editingPost}
        friends={controller.friends}
        profileUser={controller.profileUser}
        onClose={controller.handleCloseEditPost}
        onOpenLightbox={controller.handleOpenLightbox}
      />
      <PostReactionsModal controller={controller} />
      <SharePostModal
        post={controller.shareTargetPost}
        currentUser={controller.currentUser}
        isSubmitting={controller.isSharingPost}
        onClose={controller.handleCloseShareModal}
        onShareToFeed={controller.handleShareToFeed}
        onCopyLink={controller.handleCopyShareLink}
      />
      <PostSharesModal
        isOpen={Boolean(controller.sharesModalPostId)}
        shareCount={controller.sharesModalPost?.shareCount ?? 0}
        sharesData={controller.sharesData}
        isLoading={controller.isSharesLoading}
        isError={controller.isSharesError}
        currentUserId={controller.currentUser?.id}
        onClose={controller.handleCloseSharesModal}
        onChangePage={controller.handleChangeSharesPage}
        onRetry={controller.handleRetryShares}
        onOpenUserProfile={controller.handleOpenUserProfile}
      />
      <AllFriendsModal controller={controller} />
      <MediaLightboxModal controller={controller} />
      <PostAppealModal
        post={controller.appealTargetPost}
        isSubmitting={controller.isSubmittingAppeal}
        onClose={controller.handleCloseAppealModal}
        onSubmitAppeal={controller.handleSubmitPostAppeal}
      />
      <ViolationDetailModal
        target={violationModalTarget}
        onClose={() => setViolationModalTarget(null)}
      />
      <BlockUserFlowModals controller={controller.blockFlow} />
    </div>
  );
}

export { HomeView, HomeView as ClientHomeView };
