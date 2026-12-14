import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/auth';
import { Layout } from './Layout';
import { EmployeeDirectoryProvider } from './EmployeeDirectory';
import { canAccessPath } from '../router/sections';
import { ChangePasswordPage } from '../pages/ChangePassword';
import { LoadingSkeleton } from './LoadingSkeleton';

export function ProtectedRoute() {
  const { isAuthenticated, isLoading, user } = useAuthStore();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingSkeleton />
      </div>
    );
  }

  if (isAuthenticated && user?.mustChangePassword) return <ChangePasswordPage />;

  return isAuthenticated ? (
    <EmployeeDirectoryProvider><Layout>
      {canAccessPath(location.pathname, user?.permissions || []) ? <Outlet /> : <div className="empty" role="status"><h1>Раздел недоступен</h1><p>Выберите доступный раздел в меню или вернитесь в «Мою работу».</p><Link className="btn btn-primary" to="/">Моя работа</Link></div>}
    </Layout></EmployeeDirectoryProvider>
  ) : (
    <Navigate to="/login" replace state={location.pathname === '/community' && location.search ? { returnToChat: location.pathname + location.search } : undefined} />
  );
}
