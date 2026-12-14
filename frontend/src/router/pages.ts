import { lazy } from 'react';

const pagePreloaders: Record<string, () => Promise<unknown>> = {
  '/honor-board': () => import('../pages/HonorBoard'),
  '/profile': () => import('../pages/Profile'),
  '/spending': () => import('../pages/Spending'),
  '/': () => import('../pages/Dashboard'),
  '/tasks': () => import('../pages/Tasks'),
  '/my-calendar': () => import('../pages/MyCalendar'),
  '/attention': () => import('../pages/operations/Attention'),
  '/notifications': () => import('../pages/operations/Notifications'),
  '/attendance-review': () => import('../pages/operations/AttendanceReview'),
  '/advance-ledger': () => import('../pages/operations/AdvanceLedger'),
  '/my-advance-reports': () => import('../pages/operations/AdvanceLedger'),
  '/finance': () => import('../pages/Finance'),
  '/approval-routes': () => import('../pages/operations/ApprovalRoutes'),
  '/work-schedules': () => import('../pages/Planning'),
  '/approval-metrics': () => import('../pages/Planning'),
  '/documents/new': () => import('../pages/DocumentCompose'),
  '/organizations': () => import('../pages/Organizations'),
  '/departments': () => import('../pages/Departments'),
  '/people': () => import('../pages/People'),
  '/catalog': () => import('../pages/Catalog'),
  '/service-docs': () => import('../pages/ServiceDocs'),
  '/letters': () => import('../pages/Letters'),
  '/advances': () => import('../pages/Advances'),
  '/leaves': () => import('../pages/Leaves'),
  '/trips': () => import('../pages/Trips'),
  '/trip-calendar': () => import('../pages/Trips'),
  '/vacations': () => import('../pages/Vacations'),
  '/hr': () => import('../pages/Hr'),
  '/timesheet': () => import('../pages/Timesheet'),
  '/timesheet-settings': () => import('../pages/TimesheetSettings'),
  '/reports': () => import('../pages/Reports'),
  '/audit': () => import('../pages/Audit'),
  '/meetings': () => import('../pages/Meetings'),
  '/community': () => import('../pages/Community'),
  '/integrations': () => import('../pages/Integrations'),
  '/users': () => import('../pages/UserAdmin'),
  '/about': () => import('../pages/About'),
};

export const RegisterPage = lazy(() => import('../pages/Register').then(m => ({ default: m.RegisterPage })));
export const ProfilePage = lazy(() => import('../pages/Profile').then(m => ({ default: m.ProfilePage })));
export const MyCalendarPage = lazy(() => import('../pages/MyCalendar').then(m => ({ default: m.MyCalendarPage })));

export function preloadPage(path: string) {
  const normalizedPath = path.split('?')[0].replace(/\/$/, '') || '/';
  const preload = pagePreloaders[normalizedPath];
  if (preload) void preload().catch(() => undefined);
}

export const WorkSchedulesPage = lazy(() => import('../pages/Planning').then(m => ({ default: m.WorkSchedulesPage })));
export const ApprovalMetricsPage = lazy(() => import('../pages/Planning').then(m => ({ default: m.ApprovalMetricsPage })));
export const AttentionPage = lazy(() => import('../pages/operations/Attention').then(m => ({ default: m.AttentionPage })));
export const NotificationsPage = lazy(() => import('../pages/operations/Notifications').then(m => ({ default: m.NotificationsPage })));
export const AttendanceReviewPage = lazy(() => import('../pages/operations/AttendanceReview').then(m => ({ default: m.AttendanceReviewPage })));
export const AdvanceLedgerPage = lazy(() => import('../pages/operations/AdvanceLedger').then(m => ({ default: m.AdvanceLedgerPage })));
export const FinancePage = lazy(() => import('../pages/Finance').then(m => ({ default: m.FinancePage })));
export const SpendingPage = lazy(() => import('../pages/Spending').then(m => ({ default: m.SpendingPage })));
export const ApprovalRoutesPage = lazy(() => import('../pages/operations/ApprovalRoutes').then(m => ({ default: m.ApprovalRoutesPage })));

export const DashboardPage = lazy(() => import('../pages/Dashboard').then((m) => ({ default: m.DashboardPage })));
export const DocumentComposePage = lazy(() => import('../pages/DocumentCompose').then((m) => ({ default: m.DocumentComposePage })));
export const DocumentVerificationPage = lazy(() => import('../pages/DocumentVerification').then(m => ({ default: m.DocumentVerificationPage })));
export const OrganizationsPage = lazy(() => import('../pages/Organizations').then((m) => ({ default: m.OrganizationsPage })));
export const DepartmentsPage = lazy(() => import('../pages/Departments').then((m) => ({ default: m.DepartmentsPage })));
export const PeoplePage = lazy(() => import('../pages/People').then((m) => ({ default: m.PeoplePage })));
export const CatalogPage = lazy(() => import('../pages/Catalog').then((m) => ({ default: m.CatalogPage })));
export const ServiceDocsPage = lazy(() => import('../pages/ServiceDocs').then((m) => ({ default: m.ServiceDocsPage })));
export const LettersPage = lazy(() => import('../pages/Letters').then((m) => ({ default: m.LettersPage })));
export const AdvancesPage = lazy(() => import('../pages/Advances').then((m) => ({ default: m.AdvancesPage })));
export const LeavesPage = lazy(() => import('../pages/Leaves').then((m) => ({ default: m.LeavesPage })));
export const TripsPage = lazy(() => import('../pages/Trips').then((m) => ({ default: m.TripsPage })));
export const VacationsPage = lazy(() => import('../pages/Vacations').then((m) => ({ default: m.VacationsPage })));
export const HrPage = lazy(() => import('../pages/Hr').then((m) => ({ default: m.HrPage })));
export const TimesheetPage = lazy(() => import('../pages/Timesheet').then((m) => ({ default: m.TimesheetPage })));
export const TimesheetSettingsPage = lazy(() => import('../pages/TimesheetSettings').then((m) => ({ default: m.TimesheetSettingsPage })));
export const ReportsPage = lazy(() => import('../pages/Reports').then((m) => ({ default: m.ReportsPage })));
export const AuditPage = lazy(() => import('../pages/Audit').then((m) => ({ default: m.AuditPage })));
export const MeetingsPage = lazy(() => import('../pages/Meetings').then((m) => ({ default: m.MeetingsPage })));
export const IntegrationsPage = lazy(() => import('../pages/Integrations').then((m) => ({ default: m.IntegrationsPage })));
export const AboutPage = lazy(() => import('../pages/About').then((m) => ({ default: m.AboutPage })));
export const CommunityPage = lazy(() => import('../pages/Community').then((m) => ({ default: m.CommunityPage })));
export const UserAdminPage = lazy(() => import('../pages/UserAdmin').then((m) => ({ default: m.UserAdminPage })));

export const TasksPage = lazy(() => import('../pages/Tasks').then(m => ({ default: m.TasksPage })));
export const HonorBoardPage = lazy(() => import('../pages/HonorBoard').then(m => ({ default: m.HonorBoardPage })));
