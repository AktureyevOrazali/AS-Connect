import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

async function main() {
  const [emailArg, password] = process.argv.slice(2);
  const email = emailArg?.trim();
  if (!email || !password || password.length < 12) {
    throw new Error('Usage: ts-node scripts/set-admin-password.ts <existing-email> <new-password-12+-characters>');
  }
  const prisma = new PrismaClient();
  try {
    if (await prisma.user.findFirst({ where: { role: 'ADMIN' } })) {
      throw new Error('An ADMIN already exists; this one-time bootstrap has been disabled.');
    }
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) throw new Error(`Existing account not found: ${email}`);
    await prisma.user.update({ where: { id: user.id }, data: { password: await bcrypt.hash(password, 10), role: 'ADMIN', isActive: true } });
    console.log(`ADMIN assigned to existing account ${email}.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
