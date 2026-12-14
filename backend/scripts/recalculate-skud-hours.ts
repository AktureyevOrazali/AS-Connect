import { PrismaClient } from '@prisma/client';
import { getMaxHoursForDate } from '../src/timesheet/timesheet-schedule.util';

const prisma = new PrismaClient();

async function main() {
  const records = await prisma.timesheetRecord.findMany({
    where: {
      OR: [
        { source: 'hikcentral' },
        {
          AND: [
            { source: 'manual' },
            {
              comment: {
                contains: 'Загружено из',
              },
            },
          ],
        },
      ],
    },
    include: { person: true },
  });

  let updated = 0;
  let skipped = 0;

  for (const record of records) {
    let details: Record<string, unknown> = {};
    if (record.comment) {
      try {
        details = JSON.parse(record.comment) as Record<string, unknown>;
      } catch {
        details = { note: record.comment };
      }
    }

    const actualHours =
      typeof details.actualHours === 'number'
        ? details.actualHours
        : record.hours ?? undefined;

    if (actualHours === undefined) {
      skipped++;
      continue;
    }

    const maxHours = await getMaxHoursForDate(
      prisma,
      record.person?.departmentId,
      record.date,
    );
    const cappedHours = Math.min(actualHours, maxHours);

    if (record.hours !== cappedHours) {
      await prisma.timesheetRecord.update({
        where: { id: record.id },
        data: {
          hours: cappedHours,
          comment: JSON.stringify({
            ...details,
            actualHours,
          }),
        },
      });
      updated++;
    }
  }

  console.log(`Updated ${updated} records, skipped ${skipped}`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
