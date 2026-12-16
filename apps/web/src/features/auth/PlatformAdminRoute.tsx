import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { FullScreenLoader } from '@/components/feedback/FullScreenLoader';
import { useAuth } from '@/features/auth/AuthContext';

export function PlatformAdminRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return <FullScreenLoader overlay message="Verifying Platform Super Admin session..." />;
  }

  if (!user) {
    return <Navigate to="/login?redirect=/super-admin" replace />;
  }

  if (!user.isPlatformAdmin) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <>{children}</>;
}
