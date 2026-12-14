// Run from any directory. Defaults to a preview; --apply creates only missing accounts.
const path = require('node:path');
const fs = require('node:fs');
const { randomBytes } = require('node:crypto');
const bcrypt = require('bcrypt');
const { PrismaClient } = require('@prisma/client');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
const db = new PrismaClient();
const root = path.resolve(__dirname, '../..');
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

async function main() {
  const people = await db.person.findMany({
    where: { OR: [{ status: null }, { status: 'active' }] },
    include: { user: true, department: { select: { name: true } } },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
  const missing = people.filter(person => !person.user);
  if (!process.argv.includes('--apply')) {
    console.log(JSON.stringify({ activeEmployees: people.length, existingAccounts: people.length - missing.length, accountsToCreate: missing.length }));
    return;
  }
  if (!missing.length) { console.log('All active employees already have accounts. No changes.'); return; }
  const rows = [];
  const prepared = [];
  const accounts = await db.user.findMany({ select: { email: true, login: true } });
  const occupied = new Set(accounts.flatMap(account => [account.login, account.email].filter(Boolean)));
  for (const person of people) {
    if (person.user) {
      rows.push({ personId: person.id, name: person.name, department: person.department?.name || '', login: person.user.login || person.user.email, role: person.user.role, temporaryPassword: null, existing: true });
      continue;
    }
    let login = `as-${person.id.replaceAll('-', '').slice(0, 10)}`;
    while (occupied.has(login) || occupied.has(`${login}@accounts.azia.local`)) login = `as-${randomBytes(6).toString('hex')}`;
    occupied.add(login);
    const temporaryPassword = randomBytes(15).toString('base64url');
    prepared.push({ personId: person.id, name: person.name, login, email: `${login}@accounts.azia.local`, password: await bcrypt.hash(temporaryPassword, 10) });
    rows.push({ personId: person.id, name: person.name, department: person.department?.name || '', login, role: 'NONE', temporaryPassword, existing: false });
  }
  const destination = path.join(root, 'outputs', `employee-accounts-${new Date().toISOString().replaceAll(':', '-')}`);
  fs.mkdirSync(destination, { recursive: true });
  const manifestPath = path.join(destination, 'credentials.json');
  // Save the generated credentials before committing, so a disk failure cannot lose passwords.
  const manifest = { state: 'prepared', createdAt: new Date().toISOString(), rows };
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), { flag: 'wx', mode: 0o600 });
  await db.$transaction(async tx => {
    const actor = await tx.user.findFirst({ where: { role: 'ADMIN', isActive: true } });
    if (!actor) throw new Error('An active administrator is required.');
    for (const account of prepared) {
      const created = await tx.user.create({ data: { ...account, role: 'NONE', isActive: true, mustChangePassword: true } });
      await tx.person.update({ where: { id: account.personId }, data: { portal: true } });
      await tx.auditLog.create({ data: { userId: actor.id, role: actor.role, type: 'USER', object: created.id, action: JSON.stringify({ employeeAccountProvisioned: true, personId: account.personId, role: 'NONE' }) } });
    }
  }, { timeout: 120000 });
  manifest.state = 'applied';
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), { mode: 0o600 });
  const html = `<!doctype html><html lang="ru"><meta charset="utf-8"><title>Доступ сотрудников в AS-Connect</title><style>body{font:15px system-ui;margin:32px;color:#222}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ddd;padding:10px;text-align:left}input{padding:10px;width:360px;max-width:95%;margin:15px 0}code{font-size:14px} @media print{input{display:none}tr{break-inside:avoid}}</style><h1>Доступ сотрудников в AS-Connect</h1><p>Новых аккаунтов: ${prepared.length}. Существующие пароли и роли сохранены.</p><p>Администратору: передавайте сотруднику только его строку. Этот файл содержит временные пароли всех новых аккаунтов.</p><p>Вход: адрес портала → логин и временный пароль → собственный пароль от 12 символов. Затем доступны личные задачи, календарь, профиль и документы.</p><p>Роли и восстановление доступа: «Пользователи и роли». Служебный логин не является адресом электронной почты.</p><input aria-label="Поиск сотрудника" placeholder="ФИО, подразделение или логин" oninput="for(const row of document.querySelectorAll('tbody tr'))row.hidden=!row.textContent.toLocaleLowerCase('ru').includes(this.value.toLocaleLowerCase('ru'))"><table><thead><tr><th>Сотрудник</th><th>Подразделение</th><th>Логин</th><th>Временный пароль</th><th>Роль</th></tr></thead><tbody>${rows.map(row => `<tr><td>${escapeHtml(row.name)}</td><td>${escapeHtml(row.department)}</td><td><code>${escapeHtml(row.login)}</code></td><td>${row.existing ? 'Существующий пароль сохранён' : `<code>${escapeHtml(row.temporaryPassword)}</code>`}</td><td>${row.role === 'NONE' ? 'Сотрудник' : escapeHtml(row.role)}</td></tr>`).join('')}</tbody></table></html>`;
  fs.writeFileSync(path.join(destination, 'employee-access.html'), html, { flag: 'wx', mode: 0o600 });
  console.log(JSON.stringify({ created: prepared.length, preserved: rows.length - prepared.length, credentials: path.join(destination, 'employee-access.html') }));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => db.$disconnect());
