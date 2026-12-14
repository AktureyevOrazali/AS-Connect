import { PrismaClient, UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const roleUsers: { email: string; name: string; role: UserRole }[] = [
  { email: 'admin@azia.local', name: 'Администратор портала', role: UserRole.ADMIN },
  { email: 'director@azia.local', name: 'Генеральный директор', role: UserRole.DIRECTOR },
  { email: 'deputy@azia.local', name: 'Заместитель директора', role: UserRole.DEPUTY },
  { email: 'branch@azia.local', name: 'Директор филиала', role: UserRole.BRANCH_DIRECTOR },
  { email: 'manager@azia.local', name: 'Руководитель отдела', role: UserRole.MANAGER },
  { email: 'accounting@azia.local', name: 'Бухгалтер', role: UserRole.ACCOUNTING },
  { email: 'hr@azia.local', name: 'HR-специалист', role: UserRole.HR },
  { email: 'employee@azia.local', name: 'Сотрудник', role: UserRole.NONE },
];

async function main() {
  console.log('Seeding role users...');

  const password = await bcrypt.hash('demo123', 10);

  for (const u of roleUsers) {
    const existing = await prisma.user.findUnique({ where: { email: u.email } });
    if (existing) {
      await prisma.user.update({
        where: { email: u.email },
        data: { role: u.role, name: u.name },
      });
      console.log(`Updated: ${u.email} (${u.role})`);
    } else {
      await prisma.user.create({
        data: {
          email: u.email,
          password,
          name: u.name,
          role: u.role,
          isActive: true,
        },
      });
      console.log(`Created: ${u.email} (${u.role})`);
    }
  }

  console.log('Done.');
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
