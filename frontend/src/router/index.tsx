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
import { ServiceDocsPage } from '../pages/ServiceDocs';
import { LettersPage } from '../pages/Letters';
import { AdvancesPage } from '../pages/Advances';
import { LeavesPage } from '../pages/Leaves';
import { TripsPage } from '../pages/Trips';
import { VacationsPage } from '../pages/Vacations';
import { HrPage } from '../pages/Hr';
import { TimesheetPage } from '../pages/Timesheet';
import { TimesheetSettingsPage } from '../pages/TimesheetSettings';
import { ReportsPage } from '../pages/Reports';
import { AuditPage } from '../pages/Audit';
import { MeetingsPage } from '../pages/Meetings';
import { AboutPage } from '../pages/About';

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
      { path: 'service-docs', element: <ServiceDocsPage /> },
      { path: 'letters', element: <LettersPage /> },
      { path: 'advances', element: <AdvancesPage /> },
      { path: 'leaves', element: <LeavesPage /> },
      { path: 'trips', element: <TripsPage /> },
      { path: 'vacations', element: <VacationsPage /> },
      { path: 'hr', element: <HrPage /> },
      { path: 'timesheet', element: <TimesheetPage /> },
      { path: 'timesheet-settings', element: <TimesheetSettingsPage /> },
      { path: 'reports', element: <ReportsPage /> },
      { path: 'audit', element: <AuditPage /> },
      { path: 'meetings', element: <MeetingsPage /> },
      { path: 'about', element: <AboutPage /> },
    ],
  },
]);
