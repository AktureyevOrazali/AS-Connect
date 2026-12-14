import { UserRole } from '@prisma/client';

export const PORTAL_PERMISSIONS = [
  'dashboard:personal',
  'dashboard:area',
  'dashboard:functional',
  'dashboard:company',
  'news:read',
  'news:manage',
  'notifications:read',
  'documents:self',
  'documents:department',
  'documents:company',
  'documents:approve',
  'documents:hr',
  'people:read',
  'people:manage',
  'people:sensitive',
  'finance:read',
  'finance:manage',
  'timesheet:read',
  'timesheet:manage',
  'attendance:review',
  'planning:manage',
  'reports:read',
  'meetings:manage',
  'directories:manage',
  'audit:read',
  'integrations:manage',
  'community:manage',
  'users:manage',
] as const;

export type PortalPermission = (typeof PORTAL_PERMISSIONS)[number];

const BUSINESS_LEADERS: readonly PortalPermission[] = [
  'dashboard:company',
  'news:read',
  'news:manage',
  'notifications:read',
  'documents:company',
  'documents:approve',
  'people:read',
  'timesheet:read',
  'timesheet:manage',
  'attendance:review',
  'planning:manage',
  'reports:read',
  'finance:read',
  'finance:manage',
  'meetings:manage',
  'directories:manage',
  'audit:read',
  'integrations:manage',
  'community:manage',
];

const ROLE_PERMISSIONS: Record<UserRole, readonly PortalPermission[]> = {
  ADMIN: [
    'dashboard:personal',
    'news:read',
    'notifications:read',
    'documents:self',
    'integrations:manage',
  ],
  DIRECTOR: [
    ...BUSINESS_LEADERS,
    'documents:hr',
    'users:manage',
    'people:manage',
    'people:sensitive',
  ],
  DEPUTY: [
    'documents:self',
    ...BUSINESS_LEADERS.filter(
      (p) => !['dashboard:company', 'documents:company'].includes(p),
    ),
  ],
  BRANCH_DIRECTOR: [
    'dashboard:area',
    'news:read',
    'notifications:read',
    'documents:department',
    'documents:approve',
    'people:read',
    'timesheet:read',
    'timesheet:manage',
    'attendance:review',
    'planning:manage',
    'reports:read',
    'meetings:manage',
    'community:manage',
  ],
  MANAGER: [
    'dashboard:area',
    'news:read',
    'notifications:read',
    'documents:department',
    'documents:approve',
    'people:read',
    'timesheet:read',
    'timesheet:manage',
    'attendance:review',
    'planning:manage',
    'reports:read',
    'meetings:manage',
    'community:manage',
  ],
  HR: [
    'documents:approve',
    'documents:hr',
    'dashboard:functional',
    'news:read',
    'notifications:read',
    'documents:self',
    'people:read',
    'people:manage',
    'people:sensitive',
    'timesheet:read',
    'timesheet:manage',
    'attendance:review',
  ],
  ACCOUNTING: [
    'documents:approve',
    'dashboard:functional',
    'news:read',
    'notifications:read',
    'documents:self',
    'finance:read',
    'finance:manage',
    'reports:read',
  ],
  NONE: [
    'dashboard:personal',
    'news:read',
    'notifications:read',
    'documents:self',
  ],
};

export function permissionsForRole(
  role: UserRole,
): readonly PortalPermission[] {
  return [
    ...new Set<PortalPermission>([
      'dashboard:personal',
      ...(ROLE_PERMISSIONS[role] ?? []),
    ]),
  ];
}

export function hasPermission(
  role: UserRole,
  permission: PortalPermission,
): boolean {
  return permissionsForRole(role).includes(permission);
}
