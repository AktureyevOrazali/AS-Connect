import type { Prisma } from '@prisma/client';

export function tripPersonIds(doc: {
  type: string;
  personId: string;
  data?: unknown;
  lines: readonly { lineType?: string; personId?: string | null }[];
}): string[] {
  if (doc.type !== 'TRIP') return [doc.personId];
  const data = doc.data as { employees?: { personId?: unknown }[] } | null;
  return [
    ...new Set([
      doc.personId,
      ...(Array.isArray(data?.employees)
        ? data.employees.flatMap((person) =>
            person && typeof person.personId === 'string'
              ? [person.personId]
              : [],
          )
        : []),
      ...doc.lines.flatMap((line) =>
        line.lineType === 'PERSON' && line.personId ? [line.personId] : [],
      ),
    ]),
  ];
}

export function additionalTripParticipants(
  personIds: string[],
): Prisma.DocumentWhereInput[] {
  return [
    ...personIds.map((personId) => ({
      type: 'TRIP' as const,
      data: { path: ['employees'], array_contains: [{ personId }] },
    })),
    {
      type: 'TRIP',
      lines: { some: { lineType: 'PERSON', personId: { in: personIds } } },
    },
  ];
}
