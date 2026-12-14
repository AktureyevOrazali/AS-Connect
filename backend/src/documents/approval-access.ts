import { Prisma, UserRole } from '@prisma/client';
import type { RequestUser } from '../auth/interfaces/request-user.interface';
import { localDay } from '../operations/operations.util';

export const approvalRoles: UserRole[] = [
  'ADMIN',
  'DIRECTOR',
  'DEPUTY',
  'BRANCH_DIRECTOR',
  'MANAGER',
  'ACCOUNTING',
  'HR',
];
export const delegationPeople = {
  id: true,
  name: true,
  role: true,
  isActive: true,
  personId: true,
} satisfies Prisma.UserSelect;
export const delegationInclude = {
  principal: { select: delegationPeople },
  deputy: { select: delegationPeople },
} satisfies Prisma.ApprovalDelegationInclude;
export type ActiveDelegation = Prisma.ApprovalDelegationGetPayload<{
  include: typeof delegationInclude;
}>;
export type ApprovalDocument = {
  type?: string;
  data?: unknown;
  lines?: { personId?: string | null }[];
  authorId: string;
  personId?: string;
  status: string;
  approverId: string | null;
  approvalSteps?: {
    userId: string;
    state: string;
    actedById?: string | null;
  }[];
};
export interface ApprovalAccess {
  canAct: boolean;
  delegationId?: string;
  actingFor?: { id: string; name: string };
  deputy?: { id: string; name: string };
}
export function activeDelegationWhere(
  now = new Date(),
): Prisma.ApprovalDelegationWhereInput {
  const day = new Date(localDay(now));
  return {
    revokedAt: null,
    startDate: { lte: day },
    endDate: { gte: day },
    principal: { isActive: true, role: { in: approvalRoles } },
    deputy: { isActive: true, role: { in: approvalRoles } },
  };
}
export const lockDelegations = (tx: Prisma.TransactionClient) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(713049221)`;

export function approvalAccess(
  doc: ApprovalDocument,
  user: Pick<RequestUser, 'userId' | 'role' | 'personId'>,
  grants: ActiveDelegation[],
): ApprovalAccess {
  if (doc.status === 'На подпись автора')
    return {
      canAct: doc.authorId === user.userId && doc.approverId === user.userId,
    };
  const trip =
    doc.type === 'TRIP' &&
    doc.data &&
    typeof doc.data === 'object' &&
    !Array.isArray(doc.data)
      ? (doc.data as { employees?: { personId?: string }[] })
      : null;
  const beneficiaries = [
    doc.personId,
    ...(doc.type === 'TRIP'
      ? doc.lines?.map((line) => line.personId) || []
      : []),
    ...(Array.isArray(trip?.employees)
      ? trip.employees.map((person) => person?.personId)
      : []),
  ];
  if (
    doc.status !== 'На подпись' ||
    !approvalRoles.includes(user.role) ||
    doc.authorId === user.userId ||
    (user.personId && beneficiaries.includes(user.personId))
  )
    return { canAct: false };
  const steps = doc.approvalSteps || [];
  if (
    steps.some(
      (step) =>
        step.state === 'signed' &&
        (step.userId === user.userId || step.actedById === user.userId),
    )
  )
    return { canAct: false };
  if (doc.approverId === user.userId) return { canAct: true };
  if (steps.some((step) => step.userId === user.userId))
    return { canAct: false };
  const grant = grants.find(
    (item) =>
      item.principalId === doc.approverId && item.deputyId === user.userId,
  );
  return grant
    ? {
        canAct: true,
        delegationId: grant.id,
        actingFor: { id: grant.principalId, name: grant.principal.name },
      }
    : { canAct: false };
}
