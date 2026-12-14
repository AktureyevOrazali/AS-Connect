import { Suspense } from 'react';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { PublicRoute } from '../components/PublicRoute';
import { ChangePasswordPage } from '../pages/ChangePassword';
import { DocumentRegisterRedirect } from './DocumentRegisterRedirect';
import {
  AboutPage,
  HonorBoardPage,
  RegisterPage,
  ProfilePage,
  TasksPage,
  MyCalendarPage,
  WorkSchedulesPage,
  ApprovalMetricsPage,
  AttentionPage,
  NotificationsPage,
  AttendanceReviewPage,
  AdvanceLedgerPage,
  FinancePage,
  SpendingPage,
  ApprovalRoutesPage,
  AuditPage,
  CatalogPage,
  CommunityPage,
  DashboardPage,
  DocumentComposePage,
  DocumentVerificationPage,
  DepartmentsPage,
  IntegrationsPage,
  MeetingsPage,
  OrganizationsPage,
  PeoplePage,
  ReportsPage,
  ServiceDocsPage,
  TimesheetPage,
  TimesheetSettingsPage,
  TripsPage,
  VacationsPage,
  UserAdminPage,
} from './pages';

function withSuspense(Component: React.ComponentType) {
  return (
    <Suspense fallback={<LoadingSkeleton />}>
      <Component />
    </Suspense>
  );
}

export const router = createBrowserRouter([
  { path: '/verify-document/:id/:legacyHash?', element: withSuspense(DocumentVerificationPage) },
  {
    path: '/login',
    element: <PublicRoute />,
  },
  {
    path: '/register',
    element: <PublicRoute>{withSuspense(RegisterPage)}</PublicRoute>,
  },
  {
    path: '/',
    element: <ProtectedRoute />,
    children: [
      { index: true, element: withSuspense(DashboardPage) },
      { path: 'profile', element: withSuspense(ProfilePage) },
      { path: 'change-password', element: <ChangePasswordPage /> },
      { path: 'my-calendar', element: withSuspense(MyCalendarPage) },
      { path: 'tasks', element: withSuspense(TasksPage) },
      { path: 'attention', element: withSuspense(AttentionPage) },
      { path: 'notifications', element: withSuspense(NotificationsPage) },
      { path: 'attendance-review', element: withSuspense(AttendanceReviewPage) },
      { path: 'advance-ledger', element: withSuspense(AdvanceLedgerPage) },
      { path: 'my-advance-reports', element: withSuspense(AdvanceLedgerPage) },
      { path: 'finance', element: withSuspense(FinancePage) },
      { path: 'spending', element: withSuspense(SpendingPage) },
      { path: 'approval-routes', element: withSuspense(ApprovalRoutesPage) },
      { path: 'work-schedules', element: withSuspense(WorkSchedulesPage) },
      { path: 'approval-metrics', element: withSuspense(ApprovalMetricsPage) },
      { path: 'documents/new', element: withSuspense(DocumentComposePage) },
      { path: 'organizations', element: withSuspense(OrganizationsPage) },
      { path: 'departments', element: withSuspense(DepartmentsPage) },
      { path: 'people', element: withSuspense(PeoplePage) },
      { path: 'catalog', element: withSuspense(CatalogPage) },
      { path: 'service-docs', element: withSuspense(ServiceDocsPage) },
      { path: 'letters', element: <DocumentRegisterRedirect type="LETTER" /> },
      { path: 'advances', element: <DocumentRegisterRedirect type="ADVANCE" /> },
      { path: 'leaves', element: <DocumentRegisterRedirect type="LEAVE" /> },
      { path: 'trips', element: <DocumentRegisterRedirect type="TRIP" /> },
      { path: 'trip-calendar', element: withSuspense(TripsPage) },
      { path: 'vacations', element: withSuspense(VacationsPage) },
      { path: 'hr', element: <DocumentRegisterRedirect type="HR_CHANGE" /> },
      { path: 'timesheet', element: withSuspense(TimesheetPage) },
      { path: 'timesheet-settings', element: withSuspense(TimesheetSettingsPage) },
      { path: 'reports', element: withSuspense(ReportsPage) },
      { path: 'audit', element: withSuspense(AuditPage) },
      { path: 'meetings', element: withSuspense(MeetingsPage) },
      { path: 'community', element: withSuspense(CommunityPage) },
      { path: 'honor-board', element: withSuspense(HonorBoardPage) },
      { path: 'integrations', element: withSuspense(IntegrationsPage) },
      { path: 'users', element: withSuspense(UserAdminPage) },
      { path: 'about', element: withSuspense(AboutPage) },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);
