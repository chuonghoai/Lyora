import React from 'react';
import {
  AppImage,
  Button,
  EmptyState,
  ErrorState,
  formatDate,
  LoadingState,
} from '@/core';
import { BlockUserFlowModals } from '@/ui/shared/BlockUserFlowModals';
import {
  ArrowLeftIcon,
  BanIcon,
  SearchIcon,
  UserCheckIcon,
} from '../home/ClientIcons';
import { useBlockedUsersController } from './blocked-users.controller';

export const BlockedUsersView: React.FC = () => {
  const controller = useBlockedUsersController();

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5">
      {/* Đầu trang & Tìm kiếm */}
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={controller.handleNavigateBackToFeed}
                aria-label="Quay lại bảng tin"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-background transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <ArrowLeftIcon className="h-4 w-4" />
              </button>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Danh sách đã chặn
              </h1>
              {!controller.isLoading && !controller.isError && (
                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold tabular-nums text-primary-active">
                  {controller.totalItems}
                </span>
              )}
            </div>
            <p className="text-sm text-muted leading-relaxed">
              Những tài khoản trong danh sách này sẽ bị ẩn toàn bộ bài viết hai chiều và không thể nhắn tin trực tiếp cho bạn.
            </p>
          </div>
        </div>

        <label className="relative block max-w-xl">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={controller.searchText}
            onChange={controller.handleSearchChange}
            placeholder="Tìm theo tên người đã chặn..."
            className="h-11 w-full rounded-xl border border-border bg-background pl-10 pr-10 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          {controller.searchText && (
            <button
              type="button"
              onClick={controller.handleClearSearch}
              aria-label="Xóa từ khóa tìm kiếm"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted hover:text-foreground cursor-pointer"
            >
              ×
            </button>
          )}
        </label>
      </section>

      {/* Nội dung danh sách */}
      <section
        aria-label="Danh sách tài khoản đã chặn"
        className="space-y-3"
      >
        {controller.isLoading ? (
          <LoadingState
            variant="skeleton-list"
            count={4}
            label="Đang tải danh sách tài khoản đã chặn..."
          />
        ) : controller.isError ? (
          <ErrorState
            title="Không thể tải danh sách đã chặn"
            description="Kết nối đến máy chủ gặp sự cố. Vui lòng thử lại."
            onRetry={controller.handleRetry}
            secondaryAction={{
              label: 'Về bảng tin',
              onClick: controller.handleNavigateBackToFeed,
            }}
          />
        ) : controller.items.length === 0 ? (
          <EmptyState
            icon={<BanIcon className="h-5 w-5" />}
            title={
              controller.searchText.trim()
                ? 'Không tìm thấy tài khoản phù hợp'
                : 'Bạn chưa chặn người dùng nào'
            }
            description={
              controller.searchText.trim()
                ? `Không có tài khoản nào khớp với từ khóa "${controller.searchText.trim()}" trong danh sách chặn của bạn.`
                : 'Khi bạn chặn một ai đó, tài khoản của họ sẽ xuất hiện tại đây để bạn dễ dàng quản lý hoặc bỏ chặn bất cứ lúc nào.'
            }
            action={
              controller.searchText.trim()
                ? {
                    label: 'Xóa bộ lọc tìm kiếm',
                    onClick: controller.handleClearSearch,
                    variant: 'outline',
                  }
                : {
                    label: 'Đi tới Bạn bè',
                    onClick: controller.handleNavigateToFriends,
                    variant: 'outline',
                  }
            }
          />
        ) : (
          <>
            <div className="space-y-2.5">
              {controller.items.map((item) => {
                const displayName = item.user.fullName.trim() || 'Thành viên Lyora';
                const initial = displayName.charAt(0).toUpperCase();
                return (
                  <article
                    key={item.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm"
                  >
                    <button
                      type="button"
                      onClick={() => controller.handleOpenProfile(item.blockedUserId)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-xl"
                    >
                      {item.user.avatarUrl ? (
                        <AppImage
                          src={item.user.avatarUrl}
                          alt={displayName}
                          rounded
                          className="h-12 w-12 shrink-0 border border-border"
                        />
                      ) : (
                        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-border bg-secondary text-sm font-bold text-primary-active">
                          {initial}
                        </span>
                      )}

                      <span className="min-w-0 space-y-0.5">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-semibold text-foreground group-hover:text-primary group-hover:underline">
                            {displayName}
                          </span>
                          {item.isFriend && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-primary-active">
                              <UserCheckIcon className="h-3 w-3" />
                              <span>Vẫn là bạn bè</span>
                            </span>
                          )}
                        </span>
                        <span className="block text-xs text-muted">
                          Đã chặn ngày {formatDate(item.blockedAt)}
                        </span>
                      </span>
                    </button>

                    <div className="flex shrink-0 items-center justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={controller.blockFlow.isUnblocking}
                        onClick={() =>
                          controller.blockFlow.handleRequestUnblockUser({
                            id: item.blockedUserId,
                            fullName: displayName,
                          })
                        }
                        className="h-9 px-3.5 text-xs"
                      >
                        Bỏ chặn
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>

            {controller.totalPages > 1 && (
              <div className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-xs text-muted">
                <span className="tabular-nums">
                  Trang {controller.page} / {controller.totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!controller.hasPrevPage || controller.isFetching}
                    onClick={controller.handlePrevPage}
                    className="h-8 px-3 text-xs"
                  >
                    Trang trước
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!controller.hasNextPage || controller.isFetching}
                    onClick={controller.handleNextPage}
                    className="h-8 px-3 text-xs"
                  >
                    Trang sau
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      <BlockUserFlowModals controller={controller.blockFlow} />
    </div>
  );
};

export default BlockedUsersView;
