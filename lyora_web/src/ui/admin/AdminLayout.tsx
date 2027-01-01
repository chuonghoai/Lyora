import React from 'react';
import { Outlet } from 'react-router-dom';
import { ROUTES } from '@/routes/paths';
import { useAdminLayoutController } from './admin-layout.controller';
import { AdminHeader } from './components/AdminHeader';
import { AdminNotificationsModal } from './components/AdminNotificationsModal';
import { AdminSidebar } from './components/AdminSidebar';

export const AdminLayout: React.FC = () => {
  const ctrl = useAdminLayoutController();
  const isMessagesRoute =
    ctrl.location.pathname === ROUTES.ADMIN.MESSAGES ||
    ctrl.location.pathname.startsWith(`${ROUTES.ADMIN.MESSAGES}/`);

  return (
    <div
      className={
        isMessagesRoute
          ? 'h-dvh bg-background text-foreground flex flex-col'
          : 'min-h-dvh bg-background text-foreground flex flex-col'
      }
    >
      <AdminHeader
        isSidebarCollapsed={ctrl.isSidebarCollapsed}
        searchQuery={ctrl.headerSearchQuery}
        isSearchOpen={ctrl.isSearchOpen}
        searchResults={ctrl.searchResults}
        searchContainerRef={ctrl.searchContainerRef}
        notifications={ctrl.notifications}
        unreadNotificationsCount={ctrl.unreadNotificationsCount}
        isNotificationsOpen={ctrl.isNotificationsOpen}
        isLoadingNotifications={ctrl.isLoadingNotifications}
        isNotificationsError={ctrl.isNotificationsError}
        isMarkingAllNotificationsRead={ctrl.isMarkingAllNotificationsRead}
        notificationsRef={ctrl.notificationsRef}
        onSearchOpen={ctrl.handleOpenSearch}
        onSearchChange={ctrl.handleHeaderSearchChange}
        onSearchSubmit={ctrl.handleHeaderSearchSubmit}
        onSelectSearchItem={ctrl.handleSelectSearchItem}
        onClearSearch={ctrl.handleClearHeaderSearch}
        onToggleNotifications={ctrl.handleToggleNotifications}
        onSelectNotification={(n) => void ctrl.handleSelectNotification(n)}
        onMarkAllNotificationsRead={() => void ctrl.handleMarkAllNotificationsRead()}
        onRetryNotifications={ctrl.handleRetryNotifications}
        onOpenAllNotificationsModal={ctrl.handleOpenAllNotificationsModal}
        onToggleSidebarCollapse={ctrl.handleToggleSidebarCollapse}
        onOpenMobileSidebar={ctrl.handleOpenMobileSidebar}
      />

      <div className="flex flex-1 min-h-0">
        <AdminSidebar
          pathname={ctrl.location.pathname}
          userName={ctrl.user?.fullName}
          userEmail={ctrl.user?.email}
          userAvatarUrl={ctrl.user?.avatarUrl}
          userRole={ctrl.user?.role}
          pendingSupportCount={ctrl.pendingSupportCount}
          unreadMessagesCount={ctrl.unreadMessagesCount}
          moderationPending={ctrl.moderationPending}
          isCollapsed={ctrl.isSidebarCollapsed}
          isMobileOpen={ctrl.isMobileSidebarOpen}
          isLoggingOut={ctrl.isLoggingOut}
          onCloseMobile={ctrl.handleCloseMobileSidebar}
          onLogout={ctrl.handleLogout}
        />

        <main
          className={
            isMessagesRoute
              ? 'flex-1 min-w-0 min-h-0 p-0 flex flex-col overflow-hidden'
              : 'flex-1 min-w-0 px-3 py-4 md:px-2.5 md:py-5'
          }
        >
          <div className={isMessagesRoute ? 'w-full flex-1 min-h-0' : 'w-full h-full'}>
            <Outlet />
          </div>
        </main>
      </div>

      <AdminNotificationsModal
        open={ctrl.isAllNotificationsModalOpen}
        notifications={ctrl.allNotifications}
        totalCount={ctrl.allNotificationsTotal}
        unreadCount={ctrl.allNotificationsUnreadCount}
        page={ctrl.allNotificationsPage}
        totalPages={ctrl.allNotificationsTotalPages}
        searchQuery={ctrl.allNotificationsSearch}
        statusFilter={ctrl.allNotificationsStatus}
        isLoading={ctrl.isLoadingAllNotifications}
        isFetching={ctrl.isFetchingAllNotifications}
        isError={ctrl.isAllNotificationsError}
        isMarkingAllRead={ctrl.isMarkingAllNotificationsRead}
        onClose={ctrl.handleCloseAllNotificationsModal}
        onSearchChange={ctrl.handleAllNotificationsSearchChange}
        onClearSearch={ctrl.handleClearAllNotificationsSearch}
        onStatusChange={ctrl.handleAllNotificationsStatusChange}
        onResetFilters={ctrl.handleResetAllNotificationsFilters}
        onPageChange={ctrl.handleAllNotificationsPageChange}
        onSelectNotification={(n) => void ctrl.handleSelectNotification(n)}
        onMarkAllRead={() => void ctrl.handleMarkAllNotificationsRead()}
        onRetry={ctrl.handleRetryAllNotifications}
      />
    </div>
  );
};
