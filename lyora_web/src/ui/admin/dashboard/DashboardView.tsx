import React from 'react';
import { Button, formatDateTime } from '@/core';
import { useDashboardController } from './dashboard.controller';
import { RefreshIcon } from '../components/AdminIcons';
import { AiStatsSection } from '../components/AiStatsSection';
import { ContentModerationSection } from '../components/ContentModerationSection';
import {
  PlatformActivityHourlyChart,
  PlatformActivitySummaryCard,
} from '../components/PlatformActivitySection';
import { PostEngagementSection } from '../components/PostEngagementSection';
import { PostStatsSection } from '../components/PostStatsSection';
import { UserStatsSection } from '../components/UserStatsSection';

export const DashboardView: React.FC = () => {
  const ctrl = useDashboardController();

  return (
    <div className="space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-border px-0 md:px-5 pb-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Tổng quan quản trị</h1>
          <p className="text-sm text-muted">
            Theo dõi số liệu tài khoản, bài viết cộng đồng và tình trạng phản hồi của hệ thống Lyora.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {!ctrl.isHealthError && ctrl.systemHealth?.timestamp && (
            <span className="text-xs text-muted tabular-nums">
              Đồng bộ: {formatDateTime(ctrl.systemHealth.timestamp)}
            </span>
          )}

          <Button
            variant="outline"
            isLoading={ctrl.isStatsRefreshing}
            onClick={ctrl.handleRefreshStats}
            className="h-9 px-3 py-1.5 text-xs gap-1.5 border-border bg-card text-foreground hover:bg-background"
          >
            {!ctrl.isStatsRefreshing && <RefreshIcon className="w-3.5 h-3.5 text-muted" />}
            <span>Làm mới số liệu</span>
          </Button>
        </div>
      </header>

      <UserStatsSection
        stats={ctrl.userStats}
        isLoading={ctrl.isStatsLoading}
        isError={ctrl.isStatsError}
        systemHealth={ctrl.systemHealth}
        isHealthLoading={ctrl.isHealthLoading}
        isHealthError={ctrl.isHealthError}
        isCheckingHealth={ctrl.isCheckingHealth}
        lastHealthReport={ctrl.lastHealthReport}
        filterQuery={ctrl.filterQuery}
        debouncedFilter={ctrl.debouncedFilter}
        activeRoleFilter={ctrl.activeRoleFilter}
        onFilterChange={ctrl.handleFilterChange}
        onClearFilter={() => ctrl.setFilterQuery('')}
        onSelectRoleFilter={ctrl.handleSelectRoleFilter}
        onViewAllUsers={ctrl.handleViewAllUsers}
        onSelectUser={ctrl.handleOpenAdminUserDetail}
        onCheckHealth={ctrl.handleCheckHealth}
        onRefresh={ctrl.handleRetryStats}
      />

      <PostStatsSection
        stats={ctrl.postStats}
        isLoading={ctrl.isPostStatsLoading}
        isError={ctrl.isPostStatsError}
        onRetry={ctrl.handleRetryPostStats}
        onNavigateAdminPosts={ctrl.handleNavigateAdminPosts}
      />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
        <AiStatsSection
          compactGrid
          overview={ctrl.aiOverview}
          isLoading={ctrl.isAiOverviewLoading}
          isError={ctrl.isAiOverviewError}
          onRetry={ctrl.handleRetryAiOverview}
          onNavigateAdminAi={ctrl.handleNavigateAdminAi}
          onNavigateAdminAnalytics={ctrl.handleNavigateAdminAnalytics}
        />

        <PlatformActivitySummaryCard
          activity={ctrl.platformActivity}
          isLoading={ctrl.isPlatformActivityLoading}
          isError={ctrl.isPlatformActivityError}
          isToday={ctrl.isViewingTodayActivity}
          onRetry={ctrl.handleRetryPlatformActivity}
        />
      </div>

      <PlatformActivityHourlyChart
        activity={ctrl.platformActivity}
        isLoading={ctrl.isPlatformActivityLoading}
        isFetching={ctrl.isPlatformActivityFetching}
        isError={ctrl.isPlatformActivityError}
        metric={ctrl.activityMetric}
        selectedDate={ctrl.activityDate}
        maxDate={ctrl.activityMaxDate}
        dateError={ctrl.activityDateError}
        isToday={ctrl.isViewingTodayActivity}
        canGoNextDay={ctrl.canGoNextActivityDay}
        onChangeMetric={ctrl.handleSelectActivityMetric}
        onDateChange={ctrl.handleActivityDateChange}
        onPreviousDay={ctrl.handleActivityPreviousDay}
        onNextDay={ctrl.handleActivityNextDay}
        onResetToday={ctrl.handleActivityResetToday}
        onRetry={ctrl.handleRetryPlatformActivity}
      />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        <PostEngagementSection
          data={ctrl.topLikedPosts}
          isLoading={ctrl.isTopLikedPostsLoading}
          isError={ctrl.isTopLikedPostsError}
          onRetry={ctrl.handleRetryTopLikedPosts}
          onViewAll={ctrl.handleNavigateLikesLeaderboard}
          onOpenPost={ctrl.handleOpenAdminPost}
        />

        <ContentModerationSection
          items={ctrl.pendingAiReviews}
          pendingTotal={ctrl.pendingAiReviewsTotal}
          isLoading={ctrl.isPendingAiReviewsLoading}
          isError={ctrl.isPendingAiReviewsError}
          onRetry={ctrl.handleRetryPendingAiReviews}
          onViewAll={ctrl.handleNavigateAiReviews}
        />
      </div>
    </div>
  );
};

export default DashboardView;
