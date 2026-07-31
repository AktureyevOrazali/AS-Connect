import { createBrowserRouter, Navigate, Outlet } from 'react-router-dom';
import { useAuthStore } from '../store/auth';
import { Layout } from '../components/Layout';
import { LoginPage } from '../pages/Login';
import { DashboardPage } from '../pages/Dashboard';
import { OrganizationsPage } from '../pages/Organizations';
import { BranchesPage } from '../pages/Branches';
import { DepartmentsPage } from '../pages/Departments';
import { PeoplePage } from '../pages/People';
import { CatalogPage } from '../pages/Catalog';

function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuthStore();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return isAuthenticated ? <Layout><Outlet /></Layout> : <Navigate to="/login" replace />;
}

function PublicRoute() {
  const { isAuthenticated, isLoading } = useAuthStore();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return isAuthenticated ? <Navigate to="/" replace /> : <LoginPage />;
}

export const router = createBrowserRouter([
  {
    path: '/login',
    element: <PublicRoute />,
  },
  {
    path: '/',
    element: <ProtectedRoute />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'organizations', element: <OrganizationsPage /> },
      { path: 'branches', element: <BranchesPage /> },
      { path: 'departments', element: <DepartmentsPage /> },
      { path: 'people', element: <PeoplePage /> },
      { path: 'catalog', element: <CatalogPage /> },
    ],
  },
]);
