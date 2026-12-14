import { PrismaClient, UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding demo data for SKUD integration...');

  // Create default organization
  let organization = await prisma.organization.findFirst({ where: { name: 'ТОО Азия' } });
  if (!organization) {
    organization = await prisma.organization.create({
      data: {
        name: 'ТОО Азия',
        bin: '940440001930',
        city: 'Алматы',
      },
    });
  }

  // Create main root department
  let rootDepartment = await prisma.department.findFirst({ where: { name: 'Головной офис' } });
  if (!rootDepartment) {
    rootDepartment = await prisma.department.create({
      data: {
        name: 'Головной офис',
        organizationId: organization.id,
      },
    });
  }

  // Create child departments matching SKUD mock persons
  const departmentsData = [
    { name: 'Отдел продаж' },
    { name: 'Бухгалтерия' },
    { name: 'Юридический отдел' },
  ];

  const departments: Record<string, string> = {};
  for (const dep of departmentsData) {
    let record = await prisma.department.findFirst({ where: { name: dep.name } });
    if (!record) {
      record = await prisma.department.create({
        data: {
          name: dep.name,
          parentId: rootDepartment.id,
          organizationId: organization.id,
        },
      });
    }
    departments[dep.name] = record.id;
  }

  // Create people matching SKUD mock data
  const peopleData = [
    {
      name: 'Асхат Нурланов',
      iin: '770707300007',
      cardNumber: '1007',
      position: 'Менеджер по продажам',
      department: 'Отдел продаж',
      email: 'askhat.nurlanov@azia.local',
      role: UserRole.MANAGER,
    },
    {
      name: 'Динара Смагулова',
      iin: '880808300008',
      cardNumber: '1008',
      position: 'Главный бухгалтер',
      department: 'Бухгалтерия',
      email: 'dinara.smagulova@azia.local',
      role: UserRole.ACCOUNTING,
    },
    {
      name: 'Марат Есенбаев',
      iin: '990909300009',
      cardNumber: '1009',
      position: 'Юрист',
      department: 'Юридический отдел',
      email: 'marat.yesenbayev@azia.local',
      role: UserRole.HR,
    },
  ];

  for (const p of peopleData) {
    let person = await prisma.person.findFirst({ where: { iin: p.iin } });
    if (!person) {
      person = await prisma.person.create({
        data: {
          name: p.name,
          iin: p.iin,
          cardNumber: p.cardNumber,
          position: p.position,
          departmentId: departments[p.department],
          portal: true,
        },
      });
    }

    // Create linked user accounts so they can log in
    const existingUser = await prisma.user.findUnique({ where: { email: p.email } });
    if (!existingUser) {
      const hashed = await bcrypt.hash('demo123', 10);
      await prisma.user.create({
        data: {
          email: p.email,
          password: hashed,
          name: p.name,
          role: p.role,
          personId: person.id,
        },
      });
    }
  }

  console.log('Done. Created/updated:');
  console.log(`- Organization: ${organization.name}`);
  console.log(`- Root department: ${rootDepartment.name}`);
  console.log(`- Departments: ${Object.keys(departments).join(', ')}`);
  console.log(`- People: ${peopleData.map((p) => p.name).join(', ')}`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
