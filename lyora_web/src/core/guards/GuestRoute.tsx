import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { isValidUserRole } from '@/core/storage';
import { useAuthStore } from '@/core/store/authStore';
import { isAdminRole } from '@/core/types';
import { ROUTES } from '@/routes/paths';

const AUTH_PATHS = new Set<string>([
  ROUTES.AUTH.LOGIN,
  ROUTES.AUTH.REGISTER,
  ROUTES.AUTH.FORGOT_PASSWORD,
]);

export const GuestRoute: React.FC = () => {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);
  const location = useLocation();

  if (isAuthenticated && user?.id && isValidUserRole(user.role)) {
    const from = (location.state as { from?: { pathname?: string } })?.from?.pathname;
    if (isAdminRole(user.role)) {
      const target =
        from && from.startsWith(ROUTES.ADMIN.ROOT) ? from : ROUTES.ADMIN.DASHBOARD;
      return <Navigate to={target} replace />;
    }

    const defaultTarget = ROUTES.CLIENT.ROOT;
    const target =
      from &&
      !from.startsWith(ROUTES.ADMIN.ROOT) &&
      !AUTH_PATHS.has(from) &&
      from !== location.pathname
        ? from
        : defaultTarget;
    return <Navigate to={target} replace />;
  }

  return <Outlet />;
};
