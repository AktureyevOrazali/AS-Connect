import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(new URL('../backend/package.json', import.meta.url));
require('dotenv').config({ path: fileURLToPath(new URL('../backend/.env', import.meta.url)), quiet: true });
const { PrismaClient } = require('@prisma/client');
const { hash } = require('bcrypt');
const db = new PrismaClient();

const email = 'birthday-demo@example.test';
const name = 'Тестовый сотрудник (день рождения)';
const tag = 'employee-greetings-demo';
const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Qyzylorda' });
const prefix = '92' + day.slice(5).replace('-', '') + '30000';
const check = (offset) => [...prefix].reduce((sum, digit, index) => sum + Number(digit) * ((index + offset) % 11 + 1), 0) % 11;
const firstCheck = check(0);
const checksum = firstCheck === 10 ? check(2) : firstCheck;
// Keep an intentionally invalid checksum so the sample cannot be a real IIN.
const iin = prefix + ((checksum + 1) % 10);
const password = randomBytes(15).toString('base64url');

try {
  const passwordHash = await hash(password, 10);
  await db.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({ where: { email }, include: { person: true } });
    if (existing) {
      if (existing.person?.legacyId !== tag || existing.role !== 'NONE') {
        throw new Error('Адрес уже занят другой учётной записью.');
      }
      await tx.person.update({
        where: { id: existing.person.id },
        data: { iin, welcomeSeenAt: null, birthdaySeenOn: null },
      });
      await tx.user.update({
        where: { id: existing.id },
        data: { password: passwordHash, credentialVersion: { increment: 1 }, mustChangePassword: false },
      });
      return;
    }
    await tx.user.create({
      data: {
        email,
        name,
        password: passwordHash,
        person: { create: { name, iin, legacyId: tag, portal: true } },
      },
    });
  });
  console.log(JSON.stringify({ email, password, birthday: `1992-${day.slice(5)}` }));
} finally {
  await db.$disconnect();
}
