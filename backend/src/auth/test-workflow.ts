import { Prisma, UserRole } from '@prisma/client';

export const testWorkflowRoles: UserRole[] = [
  'NONE',
  'MANAGER',
  'HR',
  'ACCOUNTING',
  'BRANCH_DIRECTOR',
];

export function testWorkflowOrganization() {
  return process.env.NODE_ENV !== 'production' &&
    process.env.AZIA_TRAINING_STAND === 'true' &&
    process.env.DEV_FREE_LOGIN === 'true'
    ? process.env.TEST_WORKFLOW_ORGANIZATION_ID || undefined
    : undefined;
}

export function testWorkflowPerson(
  organizationId: string,
): Prisma.PersonWhereInput {
  return {
    status: 'active',
    department: {
      organization: { id: organizationId, name: { startsWith: 'ТЕСТ · ' } },
    },
  };
}

export function testWorkflowAccount(
  organizationId: string,
): Prisma.UserWhereInput {
  return {
    isActive: true,
    mustChangePassword: false,
    role: { in: testWorkflowRoles },
    person: testWorkflowPerson(organizationId),
  };
}
