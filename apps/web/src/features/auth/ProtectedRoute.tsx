import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';

interface ProtectedRouteProps {
  children: ReactNode;
  requiredPermissions?: string[];
}

export function ProtectedRoute({ children, requiredPermissions = [] }: ProtectedRouteProps) {
  const { user, loading, hasAnyPermission } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-sm text-slate-500">
        Verifying authenticated session...
      </div>
    );
  }

  if (!user) {
    return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname)}`} replace />;
  }

  if (requiredPermissions.length > 0 && !hasAnyPermission(requiredPermissions)) {
    return <Navigate to="/unauthorized" replace />;
  }

  const subscriptionLocked =
    !user.isPlatformAdmin &&
    Boolean(user.subscriptionStatus) &&
    user.subscriptionStatus !== 'ACTIVE';

  if (
    subscriptionLocked &&
    location.pathname !== '/app/billing' &&
    location.pathname !== '/unauthorized'
  ) {
    return <Navigate to="/app/billing?tab=subscription" replace />;
  }

  return <>{children}</>;
}
