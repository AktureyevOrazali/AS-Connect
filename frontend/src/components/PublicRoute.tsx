import { Navigate, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuthStore } from '../store/auth';
import { LoadingSkeleton } from './LoadingSkeleton';
export function PublicRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading, user } = useAuthStore();
  const { state } = useLocation();
  const returnTo = (state as { returnTo?: { pathname?: unknown; search?: unknown; hash?: unknown } } | null)?.returnTo;
  const destination = typeof returnTo?.pathname === 'string' && /^\/(?!\/)/.test(returnTo.pathname) && !returnTo.pathname.includes('\\')
    ? { pathname: returnTo.pathname, search: typeof returnTo.search === 'string' ? returnTo.search : '', hash: typeof returnTo.hash === 'string' ? returnTo.hash : '' }
    : '/';

  const fallback = <div className="auth-loading"><LoadingSkeleton variant="form" rows={3} label="Загрузка формы входа" /></div>;
  if (isLoading) return fallback;

  return isAuthenticated ? <Navigate to={user?.mustChangePassword ? '/change-password' : destination} replace /> : children;
}
