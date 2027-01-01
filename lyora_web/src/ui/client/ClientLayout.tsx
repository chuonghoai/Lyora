import React, { useEffect, useRef, useState } from "react";
import { Link, Navigate, Outlet } from "react-router-dom";
import { formatMessageBadgeCount } from "@/features/messages";
import {
  AppImage,
  Button,
  EmptyState,
  ErrorState,
  isAdminRole,
  LoadingState,
} from "@/core";
import webIconSymbol from "@/core/assets/web_icon_symbol.svg";
import { ROUTES } from "@/routes/paths";
import { AccountSecurityModal } from "@/ui/shared/account";
import {
  AvatarViolationButton,
  ViolationDetailModal,
  type ViolationModalTarget,
} from "@/ui/shared/ViolationIndicators";
import { useClientLayoutController } from "./client-layout.controller";
import {
  AlertTriangleIcon,
  AccessibilityIcon,
  BanIcon,
  BellIcon,
  ChatBubbleOutlineIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  FilmPlayIcon,
  GroupsCommunityIcon,
  HelpCircleIcon,
  HomeFeedIcon,
  ICON_SCALE_ANIMATION,
  LockIcon,
  LogoutIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  SettingsIcon,
  ShieldCheckIcon,
  UserCircleIcon,
  UsersIcon,
} from "./home/ClientIcons";

export const ClientLayout: React.FC = () => {
  const controller = useClientLayoutController();
  const [violationModalTarget, setViolationModalTarget] =
    useState<ViolationModalTarget | null>(null);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isMobileSearchOpen) return;
    const t = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(t);
  }, [isMobileSearchOpen]);

  useEffect(() => {
    setIsMobileSearchOpen(false);
  }, [controller.location.pathname, controller.location.search]);

  if (isAdminRole(controller.user?.role)) {
    return <Navigate to={ROUTES.ADMIN.DASHBOARD} replace />;
  }

  const displayName = controller.user?.fullName?.trim() || "Thành viên Lyora";
  const initials = displayName.charAt(0).toUpperCase();

  return (
    <div
      className={`min-h-dvh bg-background text-foreground flex flex-col ${
        controller.isVideosRoute ? "lg:h-dvh lg:overflow-hidden" : ""
      }`}
      data-ui
    >
      {/* Top Social Header */}
      <header className="sticky top-0 z-30 bg-card border-b border-border shadow-sm/40">
        <div className="w-full px-3 sm:px-5 lg:px-6 h-16 flex items-center justify-between gap-2 lg:gap-3">
          {/* Far Left: Brand Logo + Search Field */}
          <div className={`flex items-center gap-2 sm:gap-3 min-w-0 ${
            isMobileSearchOpen
              ? "flex-1 w-full"
              : "shrink-0 md:flex-1 md:max-w-[200px] lg:max-w-[250px] xl:max-w-[300px]"
          }`}>
            <Link
              to={ROUTES.CLIENT.ROOT}
              onClick={() => controller.handleSelectTab("all")}
              className={`items-center gap-2.5 shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2 ${
                isMobileSearchOpen ? "hidden md:flex" : "flex"
              }`}
              aria-label="Trang chủ Lyora"
            >
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-secondary/70 border border-border p-1.5 shrink-0">
                <img src={webIconSymbol} alt="" className="h-full w-full" />
              </span>
              <span className="font-bold text-foreground text-lg tracking-tight hidden sm:inline md:hidden xl:inline">
                {controller.appTitle}
              </span>
            </Link>

            <div
              ref={controller.searchRef}
              className={`relative min-w-0 ${
                isMobileSearchOpen ? "flex flex-1 items-center gap-2" : "hidden md:block md:flex-1"
              }`}
            >
              <form
                onSubmit={(e) => {
                  controller.handleSearchSubmit(e);
                  setIsMobileSearchOpen(false);
                }}
                role="search"
                className="relative flex-1 min-w-0"
              >
                <SearchIcon className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={controller.searchQuery}
                  onChange={controller.handleSearchChange}
                  onFocus={controller.handleOpenSearch}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      setIsMobileSearchOpen(false);
                      e.currentTarget.blur();
                    }
                  }}
                  placeholder="Tìm kiếm bài viết, mọi người..."
                  aria-label="Tìm kiếm trên bảng tin"
                  className="h-10 w-full rounded-full border border-border bg-background pl-9 pr-9 text-base md:text-sm text-foreground placeholder:text-muted focus:border-primary focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/30 transition-colors"
                />
                {controller.searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      controller.handleClearSearch();
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Xóa từ khóa tìm kiếm"
                    className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-full text-muted hover:bg-card hover:text-foreground cursor-pointer"
                  >
                    <CloseIcon className="w-3.5 h-3.5" />
                  </button>
                )}
              </form>
              <button
                type="button"
                onClick={() => setIsMobileSearchOpen(false)}
                aria-label="Đóng tìm kiếm"
                className="md:hidden inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-background text-foreground hover:bg-secondary/60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
              {controller.isSearchOpen && (
                <div className="fixed inset-x-3 top-[68px] z-50 max-h-[calc(100dvh-5.5rem)] overflow-y-auto md:absolute md:inset-x-auto md:left-0 md:top-[calc(100%+0.5rem)] md:w-full md:min-w-[320px] md:max-h-[70vh] rounded-xl border border-border bg-card p-2 shadow-lg">
                  {controller.searchQuery.trim().length < 2 ? (
                    <>
                      <div className="flex items-center justify-between px-2 py-2">
                        <p className="text-sm font-semibold text-foreground">
                          Tìm kiếm gần đây
                        </p>
                      </div>
                      {controller.recentSearches.length === 0 ? (
                        <p className="px-2 py-4 text-sm text-muted">
                          Chưa có tìm kiếm gần đây.
                        </p>
                      ) : (
                        controller.recentSearches.map((query) => (
                          <div
                            key={query}
                            className="flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-background"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                controller.handleSelectRecentSearch(query)
                              }
                              className="min-w-0 flex-1 truncate text-left text-sm text-foreground cursor-pointer"
                            >
                              {query}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                controller.handleRemoveRecentSearch(query)
                              }
                              aria-label={`Xóa ${query} khỏi lịch sử`}
                              className="h-7 w-7 rounded-full text-muted hover:bg-border hover:text-foreground cursor-pointer"
                            >
                              ×
                            </button>
                          </div>
                        ))
                      )}
                    </>
                  ) : (
                    <>
                      {controller.hashtagSuggestions.length > 0 && (
                        <div className="pb-2">
                          <p className="px-2 py-2 text-xs font-semibold text-muted">
                            Chủ đề (Hashtag)
                          </p>
                          {controller.hashtagSuggestions.map((tag) => (
                            <button
                              key={tag.id}
                              type="button"
                              onClick={() =>
                                controller.handleSelectSearchHashtag(tag.name)
                              }
                              className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left hover:bg-background cursor-pointer"
                            >
                              <span className="flex min-w-0 items-center gap-1.5">
                                <span className="truncate text-sm font-semibold text-primary">
                                  #{tag.name}
                                </span>
                                {tag.isFeatured && (
                                  <span className="shrink-0 rounded-full bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-primary-active">
                                    Nổi bật
                                  </span>
                                )}
                              </span>
                              <span className="shrink-0 text-xs text-muted tabular-nums">
                                {tag.postsCount.toLocaleString("vi-VN")} bài viết
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                      {controller.friendSuggestions.length > 0 && (
                        <div
                          className={
                            controller.hashtagSuggestions.length > 0
                              ? "border-t border-border pb-2 pt-2"
                              : "pb-2"
                          }
                        >
                          <p className="px-2 py-2 text-xs font-semibold text-muted">
                            Bạn bè
                          </p>
                          {controller.friendSuggestions.map((person) => (
                            <button
                              key={person.id}
                              type="button"
                              onClick={() =>
                                controller.handleSelectSearchUser(person.id)
                              }
                              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-background cursor-pointer"
                            >
                              {person.avatarUrl ? (
                                <AppImage
                                  src={person.avatarUrl}
                                  alt={person.fullName}
                                  rounded
                                  className="h-8 w-8 shrink-0 border border-border"
                                />
                              ) : (
                                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-secondary text-xs font-bold text-primary-active">
                                  {person.fullName.charAt(0)}
                                </span>
                              )}
                              <span className="truncate text-sm font-medium text-foreground">
                                {person.fullName}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                      {controller.otherSuggestions.length > 0 && (
                        <div className="border-t border-border pt-2">
                          <p className="px-2 py-2 text-xs font-semibold text-muted">
                            {controller.isAuthenticated ? "Gợi ý khác" : "Mọi người"}
                          </p>
                          {controller.otherSuggestions.map((person) => (
                            <button
                              key={person.id}
                              type="button"
                              onClick={() =>
                                controller.handleSelectSearchUser(person.id)
                              }
                              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-background cursor-pointer"
                            >
                              {person.avatarUrl ? (
                                <AppImage
                                  src={person.avatarUrl}
                                  alt={person.fullName}
                                  rounded
                                  className="h-8 w-8 shrink-0 border border-border"
                                />
                              ) : (
                                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-secondary text-xs font-bold text-primary-active">
                                  {person.fullName.charAt(0)}
                                </span>
                              )}
                              <span className="min-w-0">
                                <span className="block truncate text-sm font-medium text-foreground">
                                  {person.fullName}
                                </span>
                                <span className="block truncate text-xs text-muted">
                                  {person.workplace ||
                                    person.location ||
                                    "Thành viên Lyora"}
                                </span>
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                      {controller.isSearchingSuggestions ? (
                        <LoadingState
                          compact
                          label="Đang tìm kiếm gợi ý..."
                          className="border-none py-3"
                        />
                      ) : controller.isSearchSuggestionsError ? (
                        <ErrorState
                          compact
                          title="Không thể tải gợi ý"
                          description="Bạn vẫn có thể nhấn Enter để mở trang kết quả tìm kiếm."
                          onRetry={controller.handleRetrySearchSuggestions}
                          className="border-none py-3"
                        />
                      ) : (
                        controller.hashtagSuggestions.length === 0 &&
                        controller.friendSuggestions.length === 0 &&
                        controller.otherSuggestions.length === 0 && (
                          <p className="px-2 py-4 text-sm text-muted">
                            Không có gợi ý nhanh phù hợp. Nhấn Enter để tìm bài viết và mọi người.
                          </p>
                        )
                      )}
                      <button
                        type="button"
                        onClick={controller.handleRunSearch}
                        className="mt-1 flex w-full items-center gap-2 rounded-lg border-t border-border px-2 py-3 text-left text-sm font-semibold text-primary hover:bg-background cursor-pointer"
                      >
                        <SearchIcon className="h-4 w-4" />
                        Tìm kết quả cho “{controller.searchQuery.trim()}”
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Exact Center: Navigation Tabs (Desktop) */}
          <nav
            aria-label="Điều hướng chính cộng đồng"
            className="hidden md:flex items-center justify-center gap-1 xl:gap-1.5 shrink-0"
          >
            <button
              type="button"
              onClick={() => controller.handleSelectTab("all")}
              aria-label="Bảng tin"
              title="Bảng tin"
              className={`inline-flex items-center gap-1.5 xl:gap-2 px-2.5 lg:px-3 xl:px-3.5 py-2 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                controller.isHomeRoute && controller.activeTab === "all"
                  ? "bg-secondary text-primary"
                  : "text-muted hover:bg-background hover:text-foreground"
              }`}
            >
              <HomeFeedIcon className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline">Bảng tin</span>
            </button>

            <button
              type="button"
              onClick={controller.handleNavigateVideos}
              aria-current={controller.isVideosRoute ? "page" : undefined}
              aria-label="Video"
              title="Video"
              className={`inline-flex items-center gap-1.5 xl:gap-2 px-2.5 lg:px-3 xl:px-3.5 py-2 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                controller.isVideosRoute
                  ? "bg-secondary text-primary"
                  : "text-muted hover:bg-background hover:text-foreground"
              }`}
            >
              <FilmPlayIcon className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline">Video</span>
            </button>

            <button
              type="button"
              onClick={controller.handleNavigateGroups}
              aria-current={controller.isGroupsRoute ? "page" : undefined}
              aria-label="Hội nhóm"
              title="Hội nhóm"
              className={`inline-flex items-center gap-1.5 xl:gap-2 px-2.5 lg:px-3 xl:px-3.5 py-2 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                controller.isGroupsRoute
                  ? "bg-secondary text-primary"
                  : "text-muted hover:bg-background hover:text-foreground"
              }`}
            >
              <GroupsCommunityIcon className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline">Hội nhóm</span>
            </button>

            {controller.isAuthenticated && (
              <>
                <button
                  type="button"
                  onClick={controller.handleNavigateFriends}
                  aria-label="Bạn bè"
                  title="Bạn bè"
                  className={`inline-flex items-center gap-1.5 xl:gap-2 px-2.5 lg:px-3 xl:px-3.5 py-2 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    controller.isFriendsRoute
                      ? "bg-secondary text-primary"
                      : "text-muted hover:bg-background hover:text-foreground"
                  }`}
                >
                  <UsersIcon className="w-4 h-4 shrink-0" />
                  <span className="hidden lg:inline">Bạn bè</span>
                </button>

                <button
                  type="button"
                  onClick={controller.handleOpenProfile}
                  aria-label="Hồ sơ"
                  title="Hồ sơ"
                  className={`inline-flex items-center gap-1.5 xl:gap-2 px-2.5 lg:px-3 xl:px-3.5 py-2 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    controller.isProfileRoute
                      ? "bg-secondary text-primary"
                      : "text-muted hover:bg-background hover:text-foreground"
                  }`}
                >
                  <UserCircleIcon className="w-4 h-4 shrink-0" />
                  <span className="hidden lg:inline">Hồ sơ</span>
                </button>
              </>
            )}
          </nav>

          {/* Far Right: Guest Auth Buttons OR Authenticated Controls */}
          <div className={`items-center gap-1.5 sm:gap-2 shrink-0 ${
            isMobileSearchOpen ? "hidden md:flex" : "flex"
          }`}>
            <button
              type="button"
              onClick={() => {
                setIsMobileSearchOpen(true);
                controller.handleOpenSearch();
              }}
              aria-label="Mở tìm kiếm"
              title="Tìm kiếm"
              className="md:hidden inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-background text-foreground hover:bg-secondary/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <SearchIcon className="w-5 h-5" />
            </button>
            {!controller.isAuthenticated ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={controller.handleNavigateLogin}
                  className="h-9 px-2.5 sm:px-4 text-xs sm:text-sm whitespace-nowrap"
                >
                  Đăng nhập
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  onClick={controller.handleNavigateRegister}
                  className="h-9 px-2.5 sm:px-4 text-xs sm:text-sm whitespace-nowrap"
                >
                  Đăng ký
                </Button>
              </>
            ) : (
              <>
            <button
              type="button"
              onClick={controller.handleNavigateGroups}
              aria-label="Hội nhóm cộng đồng"
              title="Hội nhóm"
              className={`md:hidden inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                controller.isGroupsRoute
                  ? "bg-secondary text-primary"
                  : "bg-background text-foreground hover:bg-secondary/60"
              }`}
            >
              <GroupsCommunityIcon className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={controller.handleOpenComposer}
              aria-label="Đăng bài viết mới"
              title="Đăng bài viết mới"
              className="md:hidden inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary text-primary hover:bg-secondary-strong/50 active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <PlusIcon className="w-5 h-5" />
            </button>

            {/* Notification Bell */}
            <div ref={controller.notificationRef} className="relative">
              <button
                type="button"
                onClick={controller.handleToggleNotifications}
                aria-expanded={controller.isNotificationOpen}
                aria-haspopup="dialog"
                aria-label="Thông báo cộng đồng"
                title="Thông báo"
                className="group relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-transparent border-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:rounded-full"
              >
                <BellIcon
                  className={`w-6 h-6 ${ICON_SCALE_ANIMATION} ${
                    controller.isNotificationOpen
                      ? "text-primary"
                      : "text-foreground group-hover:text-primary group-focus-visible:text-primary"
                  }`}
                />
                {controller.unreadNotificationsCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-4.5 h-4.5 rounded-full bg-accent px-1 text-[11px] font-bold leading-none text-on-primary flex items-center justify-center ring-2 ring-card tabular-nums">
                    {controller.unreadNotificationsCount}
                  </span>
                )}
              </button>

              {controller.isNotificationOpen && (
                <div
                  role="dialog"
                  aria-label="Thông báo cộng đồng"
                  className="fixed inset-x-3 top-[68px] sm:inset-x-auto sm:absolute sm:right-0 sm:top-full sm:mt-2 sm:w-[420px] md:w-[460px] min-h-[320px] max-h-[78vh] flex flex-col rounded-2xl border border-border bg-card shadow-md overflow-hidden z-40"
                >
                  <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-border bg-card">
                    <div className="flex items-center gap-2 min-w-0">
                      <h2 className="text-base font-bold text-foreground whitespace-nowrap">
                        Thông báo
                      </h2>
                      {controller.unreadNotificationsCount > 0 && (
                        <span className="shrink-0 whitespace-nowrap rounded-full bg-accent/10 px-2 py-0.5 text-[11px] font-semibold text-accent tabular-nums">
                          {controller.unreadNotificationsCount} chưa đọc
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {controller.unreadNotificationsCount > 0 && (
                        <button
                          type="button"
                          disabled={controller.isMarkingAllNotificationsRead}
                          onClick={() =>
                            void controller.handleMarkAllNotificationsRead()
                          }
                          className="rounded-lg px-2 py-1 text-xs font-medium text-primary hover:bg-secondary/50 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Đánh dấu đã đọc
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={controller.handleCloseNotifications}
                        aria-label="Đóng thông báo"
                        className="text-muted hover:text-foreground p-1.5 rounded-full hover:bg-background cursor-pointer"
                      >
                        <CloseIcon className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
                    {controller.isLoadingNotifications ? (
                      <LoadingState
                        variant="skeleton-list"
                        count={3}
                        label="Đang tải thông báo..."
                      />
                    ) : controller.isNotificationsError ? (
                      <ErrorState
                        compact
                        title="Không thể tải thông báo"
                        description="Kết nối đến máy chủ bị gián đoạn. Vui lòng thử lại."
                        onRetry={controller.handleRetryNotifications}
                      />
                    ) : controller.notifications.length === 0 ? (
                      <EmptyState
                        compact
                        icon={<BellIcon className="w-5 h-5" />}
                        title="Chưa có thông báo nào"
                        description="Khi có lời mời kết bạn hoặc cập nhật mới từ cộng đồng, thông báo sẽ hiển thị tại đây."
                        action={{
                          label: "Tìm bạn bè",
                          onClick: () => {
                            controller.handleCloseNotifications();
                            controller.handleNavigateFriends();
                          },
                          variant: "outline",
                        }}
                      />
                    ) : (
                      controller.notifications.map((item) => (
                        <div
                          key={item.id}
                          className={`flex items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors ${
                            item.isRead
                              ? "border-border bg-card hover:bg-background"
                              : "border-secondary-strong/70 bg-secondary/35 hover:bg-secondary/55"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => controller.handleSelectNotification(item)}
                            className="flex min-w-0 flex-1 items-start gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-lg"
                          >
                            {item.actorName ? (
                              item.actorAvatarUrl ? (
                                <AppImage
                                  src={item.actorAvatarUrl}
                                  alt={item.actorName}
                                  rounded
                                  className="mt-0.5 h-9 w-9 shrink-0 border border-border"
                                />
                              ) : (
                                <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full border border-border bg-card text-xs font-bold text-primary-active">
                                  {item.actorName.charAt(0).toUpperCase()}
                                </span>
                              )
                            ) : (
                              <span
                                className={`mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${
                                  item.isRead
                                    ? "border-border bg-background text-muted"
                                    : "border-secondary-strong bg-card text-primary"
                                }`}
                              >
                                <BellIcon className="w-4 h-4" />
                              </span>
                            )}
                            <span className="min-w-0 flex-1 space-y-0.5">
                              <span className="block text-xs sm:text-sm font-semibold text-foreground leading-snug">
                                {item.title}
                              </span>
                              <span className="block text-xs text-muted leading-relaxed line-clamp-2">
                                {item.description}
                              </span>
                              {item.timeLabel && (
                                <span className="block pt-0.5 text-[11px] font-medium text-primary">
                                  {item.timeLabel}
                                </span>
                              )}
                            </span>
                          </button>
                          {item.friendRequestUserId && item.actorName && (
                            <Button
                              type="button"
                              variant="primary"
                              disabled={Boolean(controller.acceptingRequesterId)}
                              isLoading={
                                controller.acceptingRequesterId ===
                                item.friendRequestUserId
                              }
                              onClick={() =>
                                void controller.handleAcceptFriendRequestFromNotification(
                                  item.friendRequestUserId!,
                                  item.id,
                                  item.actorName!,
                                )
                              }
                              className="mt-0.5 h-8 shrink-0 px-2.5 py-1 text-xs"
                            >
                              Chấp nhận
                            </Button>
                          )}
                          {!item.isRead && (
                            <span
                              aria-label="Chưa đọc"
                              className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-accent"
                            />
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  <div className="shrink-0 border-t border-border bg-background/40 px-4 py-2.5 text-center">
                    <p className="text-xs text-muted">
                      Cập nhật hoạt động cộng đồng Lyora
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Header Support Button (Desktop) */}
            <button
              type="button"
              onClick={controller.handleNavigateSupport}
              title="Liên hệ hỗ trợ"
              aria-label="Liên hệ hỗ trợ"
              aria-current={controller.isSupportRoute ? "page" : undefined}
              className={`hidden md:inline-flex items-center gap-1.5 h-9 px-2.5 xl:px-3 rounded-full border text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                controller.isSupportRoute
                  ? "border-primary bg-secondary text-primary-active"
                  : "border-border bg-background text-foreground hover:border-secondary-strong hover:bg-secondary/40 hover:text-primary"
              }`}
            >
              <HelpCircleIcon className="w-4 h-4 shrink-0" />
              <span className="sr-only xl:not-sr-only">Liên hệ hỗ trợ</span>
            </button>

            {/* Header Message Button (hidden on mobile because bottom nav already shows it with badge) */}
            <button
              type="button"
              onClick={controller.handleNavigateMessages}
              title="Tin nhắn"
              aria-label={
                controller.unreadMessagesCount > 0
                  ? `Tin nhắn (${controller.unreadMessagesCount} chưa đọc)`
                  : "Tin nhắn"
              }
              aria-current={controller.isMessagesRoute ? "page" : undefined}
              className="hidden md:inline-flex group relative h-11 w-11 shrink-0 items-center justify-center rounded-full bg-transparent border-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:rounded-full"
            >
              <ChatBubbleOutlineIcon
                className={`w-6 h-6 ${ICON_SCALE_ANIMATION} ${
                  controller.isMessagesRoute
                    ? "text-primary"
                    : "text-foreground group-hover:text-primary group-focus-visible:text-primary"
                }`}
              />
              {controller.unreadMessagesCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-4.5 h-4.5 rounded-full bg-accent px-1 text-[11px] font-bold leading-none text-on-primary flex items-center justify-center ring-2 ring-card tabular-nums">
                  {formatMessageBadgeCount(controller.unreadMessagesCount)}
                </span>
              )}
            </button>

            {/* Account Dropdown */}
            <div ref={controller.accountMenuRef} className="relative">
              <div className="relative inline-flex items-center">
                <button
                  type="button"
                  onClick={controller.handleToggleAccountMenu}
                  aria-expanded={controller.isAccountMenuOpen}
                  aria-haspopup="menu"
                  aria-label="Tài khoản cá nhân"
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-background pl-1 pr-2.5 py-1 hover:border-secondary-strong transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <span className="relative h-8 w-8 rounded-full shrink-0">
                    {controller.user?.avatarUrl ? (
                      <AppImage
                        src={controller.user.avatarUrl}
                        alt={displayName}
                        rounded
                        className={`h-8 w-8 ${
                          controller.user.avatarViolation
                            ? "border border-error ring-2 ring-error"
                            : "border border-border"
                        }`}
                      />
                    ) : (
                      <span
                        className={`grid h-8 w-8 place-items-center rounded-full bg-secondary text-xs font-bold text-primary-active ${
                          controller.user?.avatarViolation
                            ? "border border-error ring-2 ring-error"
                            : ""
                        }`}
                      >
                        {initials}
                      </span>
                    )}
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-success ring-2 ring-card"
                    />
                  </span>
                  <span className="hidden lg:block text-left max-w-[130px] truncate text-xs font-semibold text-foreground">
                    {displayName}
                  </span>
                </button>

                {controller.user?.avatarViolation && (
                  <AvatarViolationButton
                    size="sm"
                    className="-top-1 -left-1 !right-auto"
                    onClick={() =>
                      setViolationModalTarget({
                        kind: "AVATAR",
                        subjectName: displayName,
                        reason: controller.user!.avatarViolation!.reason,
                        flaggedAt: controller.user!.avatarViolation!.flaggedAt,
                        evidenceUrl:
                          controller.user!.avatarViolation!.evidenceUrl ??
                          controller.user!.avatarUrl ??
                          null,
                      })
                    }
                  />
                )}
              </div>

              {controller.isAccountMenuOpen && (
                <div
                  role="menu"
                  aria-label="Menu tài khoản người dùng"
                  className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-border bg-card shadow-md overflow-hidden z-40"
                >
                  {controller.accountMenuPanel === "main" && (
                    <>
                      <div className="p-2.5 border-b border-border bg-background/40">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={controller.handleOpenProfile}
                          className="w-full flex items-center gap-3 rounded-xl border border-border bg-card p-3 text-left shadow-sm hover:border-secondary-strong hover:bg-secondary/25 transition-colors cursor-pointer"
                        >
                          <span className="relative h-10 w-10 rounded-full shrink-0">
                            {controller.user?.avatarUrl ? (
                              <AppImage
                                src={controller.user.avatarUrl}
                                alt={displayName}
                                rounded
                                className="h-10 w-10 border border-border"
                              />
                            ) : (
                              <span className="grid h-10 w-10 place-items-center rounded-full bg-secondary text-sm font-bold text-primary-active">
                                {initials}
                              </span>
                            )}
                            <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-success ring-2 ring-card" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-foreground truncate">
                              {displayName}
                            </span>
                            <span className="block text-xs text-muted truncate">
                              {controller.user?.email}
                            </span>
                            <span className="mt-0.5 block text-[11px] font-medium text-primary">
                              Xem trang cá nhân
                            </span>
                          </span>
                        </button>
                      </div>

                      <div className="p-1.5 space-y-0.5">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={controller.handleOpenProfile}
                          className="group w-full flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-foreground hover:bg-background transition-colors cursor-pointer min-h-[44px]"
                        >
                          <span className="flex items-center gap-2.5">
                            <span className="inline-flex h-8 w-8 items-center justify-center bg-transparent border-0 shrink-0">
                              <UserCircleIcon
                                className={`w-5 h-5 ${ICON_SCALE_ANIMATION} text-foreground group-hover:text-primary group-focus-visible:text-primary`}
                              />
                            </span>
                            <span>Trang cá nhân</span>
                          </span>
                          <ChevronRightIcon className="w-4 h-4 text-muted" />
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={controller.handleNavigateMessages}
                          className={`group w-full flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors cursor-pointer min-h-[44px] ${
                            controller.isMessagesRoute
                              ? "bg-secondary/60 text-primary font-semibold"
                              : "text-foreground hover:bg-background"
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <span className="inline-flex h-8 w-8 items-center justify-center bg-transparent border-0 shrink-0">
                              <ChatBubbleOutlineIcon
                                className={`w-5 h-5 ${ICON_SCALE_ANIMATION} ${
                                  controller.isMessagesRoute
                                    ? "text-primary"
                                    : "text-foreground group-hover:text-primary group-focus-visible:text-primary"
                                }`}
                              />
                            </span>
                            <span>Tin nhắn</span>
                          </span>
                          <ChevronRightIcon className="w-4 h-4 text-muted" />
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={controller.handleNavigateWarnings}
                          className={`group w-full flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors cursor-pointer min-h-[44px] ${
                            controller.isWarningsRoute
                              ? "bg-secondary/60 text-primary font-semibold"
                              : "text-foreground hover:bg-background"
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <span className="inline-flex h-8 w-8 items-center justify-center bg-transparent border-0 shrink-0">
                              <AlertTriangleIcon
                                className={`w-5 h-5 ${ICON_SCALE_ANIMATION} ${
                                  controller.unreadWarningsCount > 0
                                    ? "text-warning"
                                    : controller.isWarningsRoute
                                      ? "text-primary"
                                      : "text-foreground group-hover:text-primary group-focus-visible:text-primary"
                                }`}
                              />
                            </span>
                            <span>Cảnh cáo vi phạm</span>
                          </span>
                          <span className="flex items-center gap-1.5">
                            {controller.unreadWarningsCount > 0 && (
                              <span
                                aria-label={`${controller.unreadWarningsCount} cảnh cáo chưa đọc`}
                                className="min-w-5 h-5 px-1.5 rounded-full bg-warning text-on-primary text-[11px] font-bold leading-none inline-flex items-center justify-center tabular-nums"
                              >
                                {controller.unreadWarningsCount > 99
                                  ? "99+"
                                  : controller.unreadWarningsCount}
                              </span>
                            )}
                            <ChevronRightIcon className="w-4 h-4 text-muted" />
                          </span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={controller.handleNavigateSupport}
                          className={`group w-full flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors cursor-pointer min-h-[44px] ${
                            controller.isSupportRoute
                              ? "bg-secondary/60 text-primary font-semibold"
                              : "text-foreground hover:bg-background"
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <span className="inline-flex h-8 w-8 items-center justify-center bg-transparent border-0 shrink-0">
                              <HelpCircleIcon
                                className={`w-5 h-5 ${ICON_SCALE_ANIMATION} ${
                                  controller.isSupportRoute
                                    ? "text-primary"
                                    : "text-foreground group-hover:text-primary group-focus-visible:text-primary"
                                }`}
                              />
                            </span>
                            <span>Liên hệ hỗ trợ</span>
                          </span>
                          <ChevronRightIcon className="w-4 h-4 text-muted" />
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() =>
                            controller.handleNavigateAccountPanel("settings")
                          }
                          className="group w-full flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-foreground hover:bg-background transition-colors cursor-pointer min-h-[44px]"
                        >
                          <span className="flex items-center gap-2.5">
                            <span className="inline-flex h-8 w-8 items-center justify-center bg-transparent border-0 shrink-0">
                              <SettingsIcon
                                className={`w-5 h-5 ${ICON_SCALE_ANIMATION} text-foreground group-hover:text-primary group-focus-visible:text-primary`}
                              />
                            </span>
                            <span>Cài đặt &amp; quyền riêng tư</span>
                          </span>
                          <ChevronRightIcon className="w-4 h-4 text-muted" />
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() =>
                            controller.handleNavigateAccountPanel(
                              "accessibility",
                            )
                          }
                          className="group w-full flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-foreground hover:bg-background transition-colors cursor-pointer min-h-[44px]"
                        >
                          <span className="flex items-center gap-2.5">
                            <span className="inline-flex h-8 w-8 items-center justify-center bg-transparent border-0 shrink-0">
                              <AccessibilityIcon
                                className={`w-5 h-5 ${ICON_SCALE_ANIMATION} text-foreground group-hover:text-primary group-focus-visible:text-primary`}
                              />
                            </span>
                            <span>Màn hình &amp; trợ năng</span>
                          </span>
                          <ChevronRightIcon className="w-4 h-4 text-muted" />
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() =>
                            controller.handleNavigateAccountPanel("help")
                          }
                          className="group w-full flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-foreground hover:bg-background transition-colors cursor-pointer min-h-[44px]"
                        >
                          <span className="flex items-center gap-2.5">
                            <span className="inline-flex h-8 w-8 items-center justify-center bg-transparent border-0 shrink-0">
                              <HelpCircleIcon
                                className={`w-5 h-5 ${ICON_SCALE_ANIMATION} text-foreground group-hover:text-primary group-focus-visible:text-primary`}
                              />
                            </span>
                            <span>Trợ giúp &amp; hỗ trợ</span>
                          </span>
                          <ChevronRightIcon className="w-4 h-4 text-muted" />
                        </button>

                        <div className="my-1 border-t border-border" />

                        <button
                          type="button"
                          role="menuitem"
                          disabled={controller.isLoggingOut}
                          onClick={() => void controller.handleLogout()}
                          className="group w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-error hover:bg-error/10 disabled:opacity-50 transition-colors cursor-pointer min-h-[44px]"
                        >
                          <span className="flex items-center gap-2.5">
                            <span className="inline-flex h-8 w-8 items-center justify-center bg-transparent border-0 shrink-0">
                              <LogoutIcon
                                className={`w-5 h-5 ${ICON_SCALE_ANIMATION} text-error group-hover:text-error/80`}
                              />
                            </span>
                            <span>
                              {controller.isLoggingOut
                                ? "Đang đăng xuất..."
                                : "Đăng xuất"}
                            </span>
                          </span>
                        </button>
                      </div>
                    </>
                  )}

                  {/* Submenu: Màn hình & Trợ năng */}
                  {controller.accountMenuPanel === "accessibility" && (
                    <div className="p-3 space-y-3">
                      <div className="flex items-center gap-2 pb-2 border-b border-border">
                        <button
                          type="button"
                          onClick={() =>
                            controller.handleNavigateAccountPanel("main")
                          }
                          aria-label="Quay lại menu tài khoản"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-background text-foreground cursor-pointer"
                        >
                          <ChevronLeftIcon className="w-4 h-4" />
                        </button>
                        <h3 className="text-sm font-bold text-foreground">
                          Màn hình &amp; trợ năng
                        </h3>
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-foreground">
                          Cỡ chữ hiển thị
                        </p>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              controller.handleSelectFontScale("normal")
                            }
                            className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer ${
                              controller.fontScale === "normal"
                                ? "border-primary bg-secondary text-primary-active font-semibold"
                                : "border-border bg-background text-foreground"
                            }`}
                          >
                            <span>Mặc định</span>
                            {controller.fontScale === "normal" && (
                              <CheckIcon className="w-3.5 h-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              controller.handleSelectFontScale("large")
                            }
                            className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer ${
                              controller.fontScale === "large"
                                ? "border-primary bg-secondary text-primary-active font-semibold"
                                : "border-border bg-background text-foreground"
                            }`}
                          >
                            <span>Lớn hơn</span>
                            {controller.fontScale === "large" && (
                              <CheckIcon className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background/60 px-3 py-2.5">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-foreground">
                            Giảm hiệu ứng chuyển động
                          </p>
                          <p className="text-[11px] text-muted">
                            Hạn chế hoạt ảnh trượt/nảy khi thao tác
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={controller.reduceMotion}
                          onClick={controller.handleToggleReduceMotion}
                          className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                            controller.reduceMotion
                              ? "bg-primary justify-end"
                              : "bg-border justify-start"
                          }`}
                        >
                          <span className="h-5 w-5 rounded-full bg-card shadow-sm" />
                        </button>
                      </div>

                      <div className="rounded-xl border border-border bg-background/60 px-3 py-2 text-xs text-muted">
                        Giao diện thống nhất:{" "}
                        <strong className="text-foreground">Chế độ sáng</strong>
                      </div>
                    </div>
                  )}

                  {/* Submenu: Cài đặt & quyền riêng tư */}
                  {controller.accountMenuPanel === "settings" && (
                    <div className="p-3 space-y-3">
                      <div className="flex items-center gap-2 pb-2 border-b border-border">
                        <button
                          type="button"
                          onClick={() =>
                            controller.handleNavigateAccountPanel("main")
                          }
                          aria-label="Quay lại menu tài khoản"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-background text-foreground cursor-pointer"
                        >
                          <ChevronLeftIcon className="w-4 h-4" />
                        </button>
                        <h3 className="text-sm font-bold text-foreground">
                          Cài đặt &amp; quyền riêng tư
                        </h3>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          controller.handleOpenSecurityModal("password")
                        }
                        className="group w-full flex items-center justify-between gap-2.5 rounded-xl border border-border bg-card px-3 py-2.5 text-left text-xs font-medium text-foreground hover:bg-background transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <LockIcon className="w-4 h-4 shrink-0 text-primary" />
                          <span className="min-w-0">
                            <span className="block font-semibold">
                              Đổi mật khẩu
                            </span>
                            <span className="block text-[11px] font-normal text-muted">
                              Cập nhật mật khẩu bảo vệ tài khoản
                            </span>
                          </span>
                        </span>
                        <ChevronRightIcon className="w-4 h-4 shrink-0 text-muted" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          controller.handleOpenSecurityModal("sessions")
                        }
                        className="group w-full flex items-center justify-between gap-2.5 rounded-xl border border-border bg-card px-3 py-2.5 text-left text-xs font-medium text-foreground hover:bg-background transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <ShieldCheckIcon className="w-4 h-4 shrink-0 text-primary" />
                          <span className="min-w-0">
                            <span className="block font-semibold">
                              Quản lý phiên đăng nhập
                            </span>
                            <span className="block text-[11px] font-normal text-muted">
                              Xem &amp; đăng xuất các thiết bị khác
                            </span>
                          </span>
                        </span>
                        <ChevronRightIcon className="w-4 h-4 shrink-0 text-muted" />
                      </button>

                      <button
                        type="button"
                        onClick={controller.handleNavigateBlockedUsers}
                        className={`group w-full flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                          controller.isBlockedUsersRoute
                            ? "border-primary bg-secondary text-primary-active font-semibold"
                            : "border-border bg-card text-foreground hover:bg-background"
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <BanIcon className="w-4 h-4 shrink-0 text-error" />
                          <span className="min-w-0">
                            <span className="block font-semibold">
                              Danh sách đã chặn
                            </span>
                            <span className="block text-[11px] font-normal text-muted">
                              Quản lý &amp; bỏ chặn người dùng
                            </span>
                          </span>
                        </span>
                        <ChevronRightIcon className="w-4 h-4 shrink-0 text-muted" />
                      </button>

                      <div className="rounded-xl border border-border bg-background/60 p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-foreground">
                            Phiên đăng nhập
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-success">
                            <span className="h-1.5 w-1.5 rounded-full bg-success" />
                            Đang duy trì
                          </span>
                        </div>
                        <p className="text-xs text-muted leading-relaxed">
                          Tự động làm mới phiên an toàn mỗi lần bạn quay lại trang chủ Lyora.
                        </p>
                        <button
                          type="button"
                          onClick={controller.handleManualRefreshSession}
                          disabled={controller.isRefreshingSession}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-background disabled:opacity-50 cursor-pointer"
                        >
                          <RefreshIcon className="w-3.5 h-3.5 text-primary" />
                          <span>
                            {controller.isRefreshingSession
                              ? "Đang làm mới..."
                              : "Làm mới phiên ngay"}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Submenu: Trợ giúp & hỗ trợ */}
                  {controller.accountMenuPanel === "help" && (
                    <div className="p-3 space-y-3">
                      <div className="flex items-center gap-2 pb-2 border-b border-border">
                        <button
                          type="button"
                          onClick={() =>
                            controller.handleNavigateAccountPanel("main")
                          }
                          aria-label="Quay lại menu tài khoản"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-background text-foreground cursor-pointer"
                        >
                          <ChevronLeftIcon className="w-4 h-4" />
                        </button>
                        <h3 className="text-sm font-bold text-foreground">
                          Trợ giúp &amp; hỗ trợ
                        </h3>
                      </div>

                      <div className="rounded-xl border border-border bg-background/60 p-3 space-y-1.5 text-xs">
                        <p className="font-semibold text-foreground">
                          Trung tâm Hỗ trợ Cộng đồng Lyora
                        </p>
                        <p className="text-muted leading-relaxed">
                          Bạn có thể quản lý quyền riêng tư bài viết ngay trong trình soạn thảo, cập nhật thông tin tại Trang cá nhân hoặc liên hệ quản trị viên khi cần trợ giúp.
                        </p>
                      </div>

                      <Button
                        type="button"
                        variant="primary"
                        onClick={controller.handleNavigateSupport}
                        className="w-full text-xs"
                      >
                        <HelpCircleIcon className="w-4 h-4 mr-1.5" />
                        Liên hệ hỗ trợ
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={
          controller.isMessagesRoute
            ? "flex-1 w-full pb-16 md:pb-0"
            : controller.isVideosRoute
              ? "flex-1 min-h-0 w-full px-3 sm:px-5 lg:px-6 pt-3 pb-24 md:pb-10 lg:py-4 lg:overflow-hidden flex flex-col"
              : controller.isGroupDetailRoute
                ? "flex-1 w-full px-2 sm:px-3 lg:px-4 py-4 pb-24 md:pb-8"
                : "flex-1 w-full px-3 sm:px-5 lg:px-6 py-5 pb-24 md:pb-10"
        }
      >
        <Outlet />
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Thanh điều hướng nhanh"
        className="fixed inset-x-0 bottom-0 z-40 h-16 border-t border-border bg-card px-2 flex items-center md:hidden"
      >
        {!controller.isAuthenticated ? (
          <div className="grid grid-cols-5 gap-1 w-full">
            <button
              type="button"
              onClick={() => controller.handleSelectTab("all")}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-medium transition-colors cursor-pointer ${
                controller.isHomeRoute && controller.activeTab === "all"
                  ? "text-primary bg-secondary/70 font-semibold"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <HomeFeedIcon className="w-5 h-5" />
              <span>Bảng tin</span>
            </button>

            <button
              type="button"
              onClick={controller.handleNavigateVideos}
              aria-current={controller.isVideosRoute ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-medium transition-colors cursor-pointer ${
                controller.isVideosRoute
                  ? "text-primary bg-secondary/70 font-semibold"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <FilmPlayIcon className="w-5 h-5" />
              <span>Video</span>
            </button>

            <button
              type="button"
              onClick={controller.handleNavigateGroups}
              aria-current={controller.isGroupsRoute ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-medium transition-colors cursor-pointer ${
                controller.isGroupsRoute
                  ? "text-primary bg-secondary/70 font-semibold"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <GroupsCommunityIcon className="w-5 h-5" />
              <span>Hội nhóm</span>
            </button>

            <button
              type="button"
              onClick={controller.handleNavigateSearch}
              aria-current={controller.isSearchRoute ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-medium transition-colors cursor-pointer ${
                controller.isSearchRoute
                  ? "text-primary bg-secondary/70 font-semibold"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <SearchIcon className="w-5 h-5" />
              <span>Tìm kiếm</span>
            </button>

            <button
              type="button"
              onClick={controller.handleNavigateLogin}
              className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-medium text-primary hover:bg-secondary/50 transition-colors cursor-pointer"
            >
              <UserCircleIcon className="w-5 h-5" />
              <span>Đăng nhập</span>
            </button>
          </div>
        ) : (
        <div className="grid grid-cols-5 gap-1 w-full">
          <button
            type="button"
            onClick={() => controller.handleSelectTab("all")}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-medium transition-colors cursor-pointer ${
              controller.isHomeRoute && controller.activeTab === "all"
                ? "text-primary bg-secondary/70 font-semibold"
                : "text-muted hover:text-foreground"
            }`}
          >
            <HomeFeedIcon className="w-5 h-5" />
            <span>Bảng tin</span>
          </button>

          <button
            type="button"
            onClick={controller.handleNavigateVideos}
            aria-current={controller.isVideosRoute ? "page" : undefined}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-medium transition-colors cursor-pointer ${
              controller.isVideosRoute
                ? "text-primary bg-secondary/70 font-semibold"
                : "text-muted hover:text-foreground"
            }`}
          >
            <FilmPlayIcon className="w-5 h-5" />
            <span>Video</span>
          </button>

          <button
            type="button"
            onClick={controller.handleNavigateFriends}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-medium transition-colors cursor-pointer ${
              controller.isFriendsRoute
                ? "text-primary bg-secondary/70 font-semibold"
                : "text-muted hover:text-foreground"
            }`}
          >
            <UsersIcon className="w-5 h-5" />
            <span>Bạn bè</span>
          </button>

          <button
            type="button"
            onClick={controller.handleNavigateMessages}
            className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-medium transition-colors cursor-pointer ${
              controller.isMessagesRoute
                ? "text-primary bg-secondary/70 font-semibold"
                : "text-muted hover:text-foreground"
            }`}
          >
            <span className="relative inline-flex">
              <ChatBubbleOutlineIcon className="w-5 h-5" />
              {controller.unreadMessagesCount > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-4 h-4 rounded-full bg-accent px-1 text-[10px] font-bold leading-none text-on-primary flex items-center justify-center ring-2 ring-card tabular-nums">
                  {formatMessageBadgeCount(controller.unreadMessagesCount)}
                </span>
              )}
            </span>
            <span>Tin nhắn</span>
          </button>

          <button
            type="button"
            onClick={controller.handleOpenProfile}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-medium transition-colors cursor-pointer ${
              controller.isProfileRoute
                ? "text-primary bg-secondary/70 font-semibold"
                : "text-muted hover:text-foreground"
            }`}
          >
            <UserCircleIcon className="w-5 h-5" />
            <span>Hồ sơ</span>
          </button>
        </div>
        )}
      </nav>
      {controller.isAuthenticated && (
        <AccountSecurityModal
          isOpen={Boolean(controller.securityModalTab)}
          initialTab={controller.securityModalTab ?? "password"}
          onClose={controller.handleCloseSecurityModal}
        />
      )}
      <ViolationDetailModal
        target={violationModalTarget}
        onClose={() => setViolationModalTarget(null)}
        primaryAction={{
          label: "Mở trang hồ sơ",
          variant: "primary",
          onClick: () => {
            setViolationModalTarget(null);
            controller.handleOpenProfile();
          },
        }}
      />
    </div>
  );
};
