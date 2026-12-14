import { Navigate, useLocation } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { useAuthStore } from '../store/auth';
const LoginPage = lazy(() => import('../pages/Login').then(module => ({ default: module.LoginPage })));

export function PublicRoute({ children }: { children?: React.ReactNode }) {
  const { isAuthenticated, isLoading, user } = useAuthStore();
  const { state } = useLocation();
  const returnToChat = (state as { returnToChat?: unknown } | null)?.returnToChat;
  const destination = typeof returnToChat === 'string' && returnToChat.startsWith('/community?chat=') ? returnToChat : '/';

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return isAuthenticated ? <Navigate to={user?.mustChangePassword ? '/change-password' : destination} replace /> : (children ?? <Suspense fallback={<div className="empty" role="status">Загрузка…</div>}><LoginPage /></Suspense>);
}
