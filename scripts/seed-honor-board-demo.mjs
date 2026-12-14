import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(new URL('../backend/package.json', import.meta.url));
require('dotenv').config({ path: fileURLToPath(new URL('../backend/.env', import.meta.url)), quiet: true });
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
const id = number => `defa0010-0000-4000-8000-${String(number).padStart(12, '0')}`;
const organizationId = id(1);
const nominatorId = id(2);
const tag = 'honor-board-demo';
const month = '2026-11';
const departments = ['Сервисная служба', 'Логистика', 'Клиентский сервис', 'Инженерный отдел', 'Отдел снабжения'];
const employees = [
  ['Айгерим Садыкова', 'Ведущий инженер', 0, 98, 'Организовала обслуживание оборудования на трёх объектах без остановки работы. Помогла команде сократить время выезда на заявки.'],
  ['Данияр Омаров', 'Координатор логистики', 1, 96, 'Перестроил маршруты выездных бригад. Обеспечил своевременную доставку оборудования для всех запланированных работ.'],
  ['Анна Ким', 'Менеджер по работе с клиентами', 2, 94, 'Сопроводила запуск новых объектов и помогла клиентам освоить сервис. Получила благодарности за внимательность и оперативность.'],
  ['Руслан Ахметов', 'Инженер-проектировщик', 3, 92, 'Подготовил проект модернизации системы и предложил решение, которое упростило дальнейшее обслуживание.'],
  ['Мария Волкова', 'Специалист по снабжению', 4, 90, 'Нашла необходимые комплектующие в сжатые сроки и обеспечила бригады материалами без переноса работ.'],
  ['Ерлан Нурланов', 'Сервисный инженер', 0, 89, 'Устранил сложную неисправность на объекте и подготовил инструкцию для коллег по диагностике аналогичных случаев.'],
  ['Алина Петрова', 'Специалист клиентского сервиса', 2, 87, 'Обновила базу ответов на частые вопросы и помогла новым сотрудникам быстрее включиться в работу.'],
  ['Тимур Ибраев', 'Инженер по автоматизации', 3, 85, 'Автоматизировал регулярную проверку состояния оборудования. Сделал отчёты об отклонениях понятнее для дежурной смены.'],
  ['Екатерина Морозова', 'Диспетчер', 1, 83, 'Координировала работу выездных команд в период высокой нагрузки и обеспечила передачу всех срочных заявок.'],
  ['Арман Сериков', 'Специалист по закупкам', 4, 81, 'Согласовал поставки для новых объектов и привёл каталог материалов к единому формату.'],
];

try {
  if (process.argv.includes('--remove')) {
    await db.$transaction(async tx => {
      await tx.honorNomination.deleteMany({ where: { personId: { in: employees.map((_, index) => id(100 + index)) } } });
      await tx.person.deleteMany({ where: { id: { in: employees.map((_, index) => id(100 + index)) }, legacyId: tag } });
      await tx.user.deleteMany({ where: { id: nominatorId, email: 'honor-board-demo@azia.local' } });
      await tx.department.deleteMany({ where: { organizationId, legacyId: tag } });
      await tx.organization.deleteMany({ where: { id: organizationId, legacyId: tag } });
    });
    console.log('Демонстрационный топ-10 удалён.');
  } else {
    await db.$transaction(async tx => {
      await tx.organization.upsert({ where: { id: organizationId }, update: {}, create: { id: organizationId, name: 'Демонстрационные данные', legacyId: tag } });
      // Disabled technical author cannot sign in; real accounts are untouched.
      await tx.user.upsert({ where: { id: nominatorId }, update: {}, create: { id: nominatorId, email: 'honor-board-demo@azia.local', name: 'Демонстрационный руководитель', password: '!disabled-demo-author!', isActive: false, role: 'NONE' } });
      for (let index = 0; index < departments.length; index++) {
        await tx.department.upsert({ where: { id: id(10 + index) }, update: {}, create: { id: id(10 + index), name: `${departments[index]} · демо`, organizationId, legacyId: tag } });
      }
      for (let index = 0; index < employees.length; index++) {
        const [name, position, department, score, achievement] = employees[index];
        const personId = id(100 + index);
        const departmentId = id(10 + department);
        await tx.person.upsert({ where: { id: personId }, update: {}, create: { id: personId, name: `${name} (демо)`, position, departmentId, legacyId: tag, status: 'active', portal: false } });
        const data = { employeeName: `${name} (демо)`, position, departmentId, departmentName: `${departments[department]} · демо`, score, reason: `Демонстрационный пример. ${achievement}`, nominatorName: 'Демонстрационный руководитель' };
        await tx.honorNomination.upsert({ where: { month_personId: { month, personId } }, update: data, create: { ...data, month, personId, nominatorId } });
      }
    });
    const count = await db.honorNomination.count({ where: { month, nominatorId } });
    console.log(`Создан демонстрационный топ-${count} за ноябрь 2026. Участники и достижения вымышлены. Повторный запуск не создаёт дубликаты.`);
  }
} finally { await db.$disconnect(); }
