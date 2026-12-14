import type { Prisma } from '@prisma/client';

export const signedVacationOrder = {
  type: 'HR_CHANGE',
  status: 'Подписан',
  rejected: false,
  signing: { verifiedAt: { not: null } },
  data: { path: ['hrKind'], equals: 'VACATION' },
  startDate: { not: null },
  endDate: { not: null },
} satisfies Prisma.DocumentWhereInput;

export const vacationAbsence = 'Отпуск';
export const unpaidVacationAbsence = 'Отпуск без содержания';

export function vacationAbsenceLabel(data: unknown) {
  return (data as { leaveKind?: string } | null)?.leaveKind === 'без содержания'
    ? unpaidVacationAbsence
    : vacationAbsence;
}
