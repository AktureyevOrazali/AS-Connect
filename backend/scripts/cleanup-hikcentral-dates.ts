import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const result = await prisma.timesheetRecord.deleteMany({
    where: {
      source: 'hikcentral',
      date: {
        gte: new Date('2026-08-16T00:00:00Z'),
        lt: new Date('2026-08-17T00:00:00Z'),
      },
    },
  });
  console.log('Deleted records:', result.count);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
