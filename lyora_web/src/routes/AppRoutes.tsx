import React, { Suspense, lazy } from 'react';
import { createBrowserRouter, Navigate, RouterProvider, useParams } from 'react-router-dom';
import { ClientLayout } from '@/ui/client/ClientLayout';
import { AdminLayout } from '@/ui/admin/AdminLayout';
import { RoleRoute, GuestRoute, LoadingSpinner, useAuthStore } from '@/core';
import { getClientPostDetailPath, getClientProfilePath, ROUTES } from './paths';

const ClientHomeView = lazy(
  () => import('@/ui/client/home/HomeView'),
);
const VideosView = lazy(
  () => import('@/ui/client/videos/VideosView'),
);
const ProfileView = lazy(
  () => import('@/ui/client/profile/ProfileView'),
);
const ClientPostDetailView = lazy(
  () => import('@/ui/client/post-detail/ClientPostDetailView'),
);
const MessagesPage = lazy(
  () => import('@/ui/client/messages/MessagesPage'),
);
const ClientSupportView = lazy(
  () => import('@/ui/client/support/ClientSupportView'),
);
const FriendsView = lazy(
  () => import('@/ui/client/friends/FriendsView'),
);
const ViolationWarningsView = lazy(
  () => import('@/ui/client/warnings/ViolationWarningsView'),
);
const BlockedUsersView = lazy(
  () => import('@/ui/client/blocked-users/BlockedUsersView'),
);
const GroupsView = lazy(
  () => import('@/ui/client/groups/GroupsView'),
);
const GroupDetailView = lazy(
  () => import('@/ui/client/groups/GroupDetailView'),
);
const SearchResultsView = lazy(
  () => import('@/ui/client/search/SearchResultsView'),
);
const HashtagFeedView = lazy(
  () => import('@/ui/client/hashtag/HashtagFeedView'),
);
const AdminDashboardView = lazy(
  () => import('@/ui/admin/dashboard/DashboardView'),
);
const AdminUsersView = lazy(
  () => import('@/ui/admin/users/AdminUsersView'),
);
const AdminUserDetailView = lazy(
  () => import('@/ui/admin/users/AdminUserDetailView'),
);
const AdminPostsView = lazy(
  () => import('@/ui/admin/posts/AdminPostsView'),
);
const AdminPostLikesLeaderboardView = lazy(
  () => import('@/ui/admin/posts/AdminPostLikesLeaderboardView'),
);
const AdminReportsView = lazy(
  () => import('@/ui/admin/reports/AdminReportsView'),
);
const AdminGroupsView = lazy(
  () => import('@/ui/admin/groups/AdminGroupsView'),
);
const AdminGroupDetailView = lazy(
  () => import('@/ui/admin/groups/AdminGroupDetailView'),
);
const AdminSupportView = lazy(
  () => import('@/ui/admin/support/AdminSupportView'),
);
const AdminMessagesView = lazy(
  () => import('@/ui/admin/messages/AdminMessagesView'),
);
const AdminAiView = lazy(() => import('@/ui/admin/ai/AdminAiView'));
const AdminAnalyticsView = lazy(
  () => import('@/ui/admin/analytics/AdminAnalyticsView'),
);
const AdminSettingsView = lazy(
  () => import('@/ui/admin/settings/AdminSettingsView'),
);
const AdminProfileView = lazy(
  () => import('@/ui/admin/profile/AdminProfileView'),
);
const LoginView = lazy(
  () => import('@/ui/auth/login/LoginView'),
);
const RegisterView = lazy(
  () => import('@/ui/auth/register/RegisterView'),
);
const ForgotPasswordView = lazy(
  () => import('@/ui/auth/forgot-password/ForgotPasswordView'),
);

const PageLoader: React.FC = () => (
  <div className="min-h-[40vh] flex items-center justify-center">
    <LoadingSpinner size="lg" />
  </div>
);

const LegacyProfileRedirect: React.FC = () => {
  const { userId } = useParams<{ userId?: string }>();
  const currentUser = useAuthStore((s) => s.user);
  const trimmedUserId = userId?.trim();
  if ((!trimmedUserId || trimmedUserId === 'me') && !currentUser?.id) {
    return <Navigate to={ROUTES.AUTH.LOGIN} replace />;
  }
  return <Navigate to={getClientProfilePath(trimmedUserId, currentUser?.id)} replace />;
};

const LegacyPostDetailRedirect: React.FC = () => {
  const { postId } = useParams<{ postId?: string }>();
  const target = postId ? getClientPostDetailPath(postId) : ROUTES.CLIENT.ROOT;
  return <Navigate to={target} replace />;
};

export const router = createBrowserRouter([
  {
    path: ROUTES.AUTH.LOGIN,
    element: <GuestRoute />,
    children: [
      {
        index: true,
        element: (
          <Suspense fallback={<PageLoader />}>
            <LoginView />
          </Suspense>
        ),
      },
    ],
  },
  {
    path: ROUTES.AUTH.REGISTER,
    element: <GuestRoute />,
    children: [
      {
        index: true,
        element: (
          <Suspense fallback={<PageLoader />}>
            <RegisterView />
          </Suspense>
        ),
      },
    ],
  },
  {
    path: ROUTES.AUTH.FORGOT_PASSWORD,
    element: <GuestRoute />,
    children: [
      {
        index: true,
        element: (
          <Suspense fallback={<PageLoader />}>
            <ForgotPasswordView />
          </Suspense>
        ),
      },
    ],
  },
  {
    path: ROUTES.CLIENT.ROOT,
    element: <RoleRoute allowedRoles={['CLIENT']} requireAuth={false} />,
    children: [
      {
        element: <ClientLayout />,
        children: [
          {
            index: true,
            element: (
              <Suspense fallback={<PageLoader />}>
                <ClientHomeView />
              </Suspense>
            ),
          },
          {
            path: 'videos',
            element: (
              <Suspense fallback={<PageLoader />}>
                <VideosView />
              </Suspense>
            ),
          },
          {
            path: 'groups',
            element: (
              <Suspense fallback={<PageLoader />}>
                <GroupsView />
              </Suspense>
            ),
          },
          {
            path: 'groups/:groupId',
            element: (
              <Suspense fallback={<PageLoader />}>
                <GroupDetailView />
              </Suspense>
            ),
          },
          {
            path: 'search',
            element: <Suspense fallback={<PageLoader />}><SearchResultsView /></Suspense>,
          },
          {
            path: 'hashtag/:tag',
            element: (
              <Suspense fallback={<PageLoader />}>
                <HashtagFeedView />
              </Suspense>
            ),
          },
          {
            path: 'post/:postId',
            element: (
              <Suspense fallback={<PageLoader />}>
                <ClientPostDetailView />
              </Suspense>
            ),
          },
          {
            path: 'posts/:postId',
            element: <LegacyPostDetailRedirect />,
          },
          {
            path: 'profile/:userId',
            element: <LegacyProfileRedirect />,
          },
          {
            element: <RoleRoute allowedRoles={['CLIENT']} requireAuth={true} />,
            children: [
              {
                path: 'messages',
                element: (
                  <Suspense fallback={<PageLoader />}>
                    <MessagesPage />
                  </Suspense>
                ),
              },
              {
                path: 'friends',
                element: (
                  <Suspense fallback={<PageLoader />}>
                    <FriendsView />
                  </Suspense>
                ),
              },
              {
                path: 'blocked-users',
                element: (
                  <Suspense fallback={<PageLoader />}>
                    <BlockedUsersView />
                  </Suspense>
                ),
              },
              {
                path: 'warnings',
                element: (
                  <Suspense fallback={<PageLoader />}>
                    <ViolationWarningsView />
                  </Suspense>
                ),
              },
              {
                path: 'support',
                element: (
                  <Suspense fallback={<PageLoader />}>
                    <ClientSupportView />
                  </Suspense>
                ),
              },
              {
                path: 'me',
                element: <LegacyProfileRedirect />,
              },
              {
                path: 'profile',
                element: <LegacyProfileRedirect />,
              },
            ],
          },
          {
            path: ':userId',
            element: (
              <Suspense fallback={<PageLoader />}>
                <ProfileView />
              </Suspense>
            ),
          },
        ],
      },
    ],
  },
  {
    path: ROUTES.ADMIN.ROOT,
    element: <RoleRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']} requireAuth={true} />,
    children: [
      {
        element: <AdminLayout />,
        children: [
          {
            index: true,
            element: (
              <Suspense fallback={<PageLoader />}>
                <AdminDashboardView />
              </Suspense>
            ),
          },
          {
            path: 'users',
            element: (
              <Suspense fallback={<PageLoader />}>
                <AdminUsersView />
              </Suspense>
            ),
          },
          {
            path: 'users/:userId',
            element: (
              <Suspense fallback={<PageLoader />}>
                <AdminUserDetailView />
              </Suspense>
            ),
          },
          {
            path: 'posts',
            element: (
              <Suspense fallback={<PageLoader />}>
                <AdminPostsView />
              </Suspense>
            ),
          },
          {
            path: 'posts/likes-leaderboard',
            element: (
              <Suspense fallback={<PageLoader />}>
                <AdminPostLikesLeaderboardView />
              </Suspense>
            ),
          },
          {
            path: 'groups',
            element: (
              <Suspense fallback={<PageLoader />}>
                <AdminGroupsView />
              </Suspense>
            ),
          },
          {
            path: 'groups/:groupId',
            element: (
              <Suspense fallback={<PageLoader />}>
                <AdminGroupDetailView />
              </Suspense>
            ),
          },
          {
            path: 'reports',
            element: (
              <Suspense fallback={<PageLoader />}>
                <AdminReportsView />
              </Suspense>
            ),
          },
          {
            path: 'support',
            element: (
              <Suspense fallback={<PageLoader />}>
                <AdminSupportView />
              </Suspense>
            ),
          },
          {
            path: 'messages',
            element: (
              <Suspense fallback={<PageLoader />}>
                <AdminMessagesView />
              </Suspense>
            ),
          },
          {
            path: 'ai',
            element: (
              <Suspense fallback={<PageLoader />}>
                <AdminAiView />
              </Suspense>
            ),
          },
          {
            path: 'analytics',
            element: (
              <Suspense fallback={<PageLoader />}>
                <AdminAnalyticsView />
              </Suspense>
            ),
          },
          {
            path: 'settings',
            element: (
              <Suspense fallback={<PageLoader />}>
                <AdminSettingsView />
              </Suspense>
            ),
          },
          {
            path: 'profile',
            element: (
              <Suspense fallback={<PageLoader />}>
                <AdminProfileView />
              </Suspense>
            ),
          },
          {
            path: '*',
            element: <Navigate to={ROUTES.ADMIN.DASHBOARD} replace />,
          },
        ],
      },
    ],
  },
  {
    path: '*',
    element: <Navigate to={ROUTES.CLIENT.ROOT} replace />,
  },
]);

export function AppRoutes() {
  return <RouterProvider router={router} />;
}
