import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const dept = await prisma.department.findFirst({
    where: { name: 'Арендаторы' },
  });
  if (!dept) {
    console.log('Department Арендаторы not found');
    await prisma.$disconnect();
    return;
  }

  const people = await prisma.person.findMany({
    where: { departmentId: dept.id },
  });

  const result = await prisma.timesheetRecord.deleteMany({
    where: {
      personId: { in: people.map((p) => p.id) },
    },
  });

  console.log(`Deleted ${result.count} timesheet records for Арендаторы`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
