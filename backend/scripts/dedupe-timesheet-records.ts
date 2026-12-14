import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Find duplicate records per person+date that came from SKUD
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
    orderBy: [{ personId: 'asc' }, { date: 'asc' }, { createdAt: 'asc' }],
  });

  const groups = new Map<string, typeof records>();
  for (const r of records) {
    const key = `${r.personId}#${r.date.toISOString().slice(0, 10)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  }

  let deleted = 0;
  for (const [, list] of groups) {
    if (list.length <= 1) continue;
    // Keep the most recent record, delete the rest
    const [, ...duplicates] = list;
    for (const dup of duplicates) {
      await prisma.timesheetRecord.delete({ where: { id: dup.id } });
      deleted++;
    }
  }

  console.log(`Deleted ${deleted} duplicate records`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
