import { RouteSkeleton } from './RouteSkeleton';
import { createBrowserRouter, Navigate, useLocation } from 'react-router-dom';
import { calendarPath } from './sections';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { PublicRoute } from '../components/PublicRoute';
import { ChangePasswordPage } from '../pages/ChangePassword';
import { DocumentRegisterRedirect } from './DocumentRegisterRedirect';
import { routePages } from './pages';

const publicPage = (page: 'LoginPage' | 'RegisterPage') => async () => {
  const { Component } = await routePages[page]();
  return { element: <PublicRoute><Component /></PublicRoute> };
};

function CalendarRedirect({ calendar }: { calendar: 'trips' | 'vacations' }) {
  const { search, hash } = useLocation();
  const params = new URLSearchParams(search);
  params.set('calendar', calendar);
  return <Navigate to={{ pathname: calendarPath, search: params.toString(), hash }} replace />;
}

export const router = createBrowserRouter([
  { path: '/verify-document/:id/:legacyHash?', HydrateFallback: RouteSkeleton, lazy: routePages.DocumentVerificationPage },
  {
    path: '/login',
    HydrateFallback: RouteSkeleton,
    lazy: publicPage('LoginPage'),
  },
  {
    path: '/register',
    HydrateFallback: RouteSkeleton,
    lazy: publicPage('RegisterPage'),
  },
  {
    path: '/',
    HydrateFallback: RouteSkeleton,
    element: <ProtectedRoute />,
    children: [
      { index: true, lazy: routePages.DashboardPage },
      { path: 'profile', lazy: routePages.ProfilePage },
      { path: 'change-password', element: <ChangePasswordPage /> },
      { path: 'my-calendar', lazy: routePages.MyCalendarPage },
      { path: 'tasks', lazy: routePages.TasksPage },
      { path: 'attention', lazy: routePages.AttentionPage },
      { path: 'notifications', lazy: routePages.NotificationsPage },
      { path: 'attendance-review', lazy: routePages.AttendanceReviewPage },
      { path: 'advance-ledger', lazy: routePages.AdvanceLedgerPage },
      { path: 'my-advance-reports', lazy: routePages.AdvanceLedgerPage },
      { path: 'finance', lazy: routePages.FinancePage },
      { path: 'spending', lazy: routePages.SpendingPage },
      { path: 'approval-routes', lazy: routePages.ApprovalRoutesPage },
      { path: 'work-schedules', lazy: routePages.WorkSchedulesPage },
      { path: 'approval-metrics', lazy: routePages.ApprovalMetricsPage },
      { path: 'documents/new', lazy: routePages.DocumentComposePage },
      { path: 'organizations', lazy: routePages.OrganizationsPage },
      { path: 'departments', lazy: routePages.DepartmentsPage },
      { path: 'people', lazy: routePages.PeoplePage },
      { path: 'catalog', lazy: routePages.CatalogPage },
      { path: 'service-docs', lazy: routePages.ServiceDocsPage },
      { path: 'letters', element: <DocumentRegisterRedirect type="LETTER" /> },
      { path: 'advances', element: <DocumentRegisterRedirect type="ADVANCE" /> },
      { path: 'leaves', element: <DocumentRegisterRedirect type="LEAVE" /> },
      { path: 'trips', element: <DocumentRegisterRedirect type="TRIP" /> },
      { path: 'trip-calendar', element: <CalendarRedirect calendar="trips" /> },
      { path: 'vacations', element: <CalendarRedirect calendar="vacations" /> },
      { path: 'hr', element: <DocumentRegisterRedirect type="HR_CHANGE" /> },
      { path: 'timesheet', lazy: routePages.TimesheetPage },
      { path: 'timesheet-settings', lazy: routePages.TimesheetSettingsPage },
      { path: 'reports', lazy: routePages.ReportsPage },
      { path: 'audit', lazy: routePages.AuditPage },
      { path: 'meetings', lazy: routePages.MeetingsPage },
      { path: 'community', lazy: routePages.CommunityPage },
      { path: 'honor-board', lazy: routePages.HonorBoardPage },
      { path: 'integrations', lazy: routePages.IntegrationsPage },
      { path: 'users', lazy: routePages.UserAdminPage },
      { path: 'about', lazy: routePages.AboutPage },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);
