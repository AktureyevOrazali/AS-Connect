import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const dept = await prisma.department.findFirst({
    where: { name: { contains: 'Арендатор', mode: 'insensitive' } },
  });

  if (!dept) {
    console.log('Отдел с названием "Арендаторы" не найден.');
    return;
  }

  console.log(`Найден отдел: ${dept.name} (${dept.id})`);

  const people = await prisma.person.findMany({
    where: { departmentId: dept.id },
    include: { user: true },
  });

  console.log(`Найдено сотрудников арендаторов: ${people.length}`);

  if (people.length === 0) {
    console.log('Удаляю пустой отдел Арендаторы.');
    await prisma.department.delete({ where: { id: dept.id } });
    return;
  }

  for (const p of people) {
    console.log(`Удаляю сотрудника: ${p.name} (${p.id})`);
    await prisma.timesheetRecord.deleteMany({ where: { personId: p.id } });
    await prisma.vacation.deleteMany({ where: { personId: p.id } });
    await prisma.documentLine.deleteMany({ where: { personId: p.id } });
    await prisma.document.deleteMany({ where: { personId: p.id } });
    await prisma.dossier.deleteMany({ where: { personId: p.id } });
    if (p.user) {
      await prisma.user.deleteMany({ where: { personId: p.id } });
    }
    await prisma.person.delete({ where: { id: p.id } });
  }

  await prisma.department.delete({ where: { id: dept.id } });
  console.log('Отдел Арендаторы и все его сотрудники удалены.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
