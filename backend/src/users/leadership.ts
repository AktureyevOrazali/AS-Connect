import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

export const lockLeadership = (tx: Prisma.TransactionClient) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(713049222)`;

export async function assertLeaderAssignment(
  tx: Prisma.TransactionClient,
  account: {
    id?: string;
    role: string;
    isActive: boolean;
    personId: string | null;
    managedOrganizationId?: string | null;
  },
  departmentOverride?: string | null,
) {
  if (account.managedOrganizationId && account.role === 'BRANCH_DIRECTOR') {
    if (!account.personId)
      throw new BadRequestException(
        'Директору организации нужна карточка сотрудника',
      );
    return;
  }
  if (
    !account.isActive ||
    !['MANAGER', 'BRANCH_DIRECTOR'].includes(account.role)
  )
    return;
  const person = account.personId
    ? await tx.person.findUnique({
        where: { id: account.personId },
        select: { departmentId: true },
      })
    : null;
  const departmentId =
    departmentOverride === undefined
      ? person?.departmentId
      : departmentOverride;
  if (!departmentId)
    throw new BadRequestException(
      'Руководителю нужна карточка сотрудника с подразделением',
    );
}
