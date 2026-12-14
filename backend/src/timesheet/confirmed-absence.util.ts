import { PrismaService } from '../prisma/prisma.service';
import {
  additionalTripParticipants,
  tripPersonIds,
} from '../documents/trip-participants';
import {
  signedVacationOrder,
  vacationAbsence,
  vacationAbsenceLabel,
} from '../vacations/vacation-order';

export async function confirmedAbsences(
  db: PrismaService,
  personIds: string[],
  start: Date,
  end: Date,
) {
  if (!personIds.length) return new Map<string, string>();
  const [vacations, documents] = await Promise.all([
    db.vacation.findMany({
      where: {
        personId: { in: personIds },
        status: { in: ['В отпуске', 'Завершен'] },
        startDate: { lt: end },
        endDate: { gte: start },
      },
      select: { personId: true, startDate: true, endDate: true },
    }),
    db.document.findMany({
      where: {
        status: 'Подписан',
        signing: { verifiedAt: { not: null } },
        OR: [
          { ...signedVacationOrder, personId: { in: personIds } },
          { type: 'TRIP', personId: { in: personIds } },
          ...additionalTripParticipants(personIds),
          {
            type: 'LEAVE',
            personId: { in: personIds },
            data: { path: ['kind'], equals: 'больничный' },
          },
        ],
        startDate: { lt: end },
        endDate: { gte: start },
      },
      select: {
        personId: true,
        type: true,
        data: true,
        startDate: true,
        endDate: true,
        lines: { select: { personId: true, lineType: true } },
      },
    }),
  ]);
  const employees = new Set(personIds);
  const periods = [
    ...vacations.map((v) => ({
      personId: v.personId,
      start: v.startDate,
      end: v.endDate,
      kind: vacationAbsence,
    })),
    ...documents.flatMap((doc) => {
      const { startDate: start, endDate: end, type, data } = doc;
      if (
        !start ||
        !end ||
        (type === 'LEAVE' &&
          (data as { kind?: string } | null)?.kind !== 'больничный')
      )
        return [];
      const kind =
        type === 'TRIP'
          ? 'Командировка'
          : type === 'HR_CHANGE'
            ? vacationAbsenceLabel(data)
            : 'Больничный';
      return tripPersonIds(doc)
        .filter((id) => employees.has(id))
        .map((personId) => ({ personId, start, end, kind }));
    }),
  ];
  // Orders take precedence if an older absence overlaps the confirmed vacation.
  const orderedPeriods = periods
    .filter(
      (period) =>
        period.kind === 'Командировка' || period.kind === 'Больничный',
    )
    .concat(
      periods.filter(
        (period) =>
          period.kind !== 'Командировка' && period.kind !== 'Больничный',
      ),
    );
  const map = new Map<string, string>();
  for (const period of orderedPeriods)
    for (
      let date = Math.max(
        start.getTime(),
        Date.parse(period.start.toISOString().slice(0, 10)),
      );
      date < end.getTime() &&
      date <= Date.parse(period.end.toISOString().slice(0, 10));
      date += 86400000
    )
      map.set(
        period.personId + '#' + new Date(date).toISOString().slice(0, 10),
        period.kind,
      );
  return map;
}
