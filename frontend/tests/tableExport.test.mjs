import test from 'node:test';
import assert from 'node:assert/strict';
import { createCsv, exportFileName } from '../src/utils/tableExport.ts';
import { timesheetSheets } from '../src/utils/timesheetExport.ts';
import { attendanceSheets } from '../src/utils/attendanceExport.ts';
import { advanceSheets } from '../src/utils/advanceExport.ts';

test('CSV escapes separators, quotes, formulas and aligns short rows without leaking non-finite numbers', () => {
  const csv = createCsv({ name: 'Тест', columns: ['А', 'Б', 'В'], rows: [['=1+1', 'а;"б"\nв', -12.5], ['@cmd', true], [null, NaN, Infinity]] });
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('"\'=1+1";"а;""б""\nв";"-12,5"'));
  assert.ok(csv.includes('"\'@cmd";"Да";""'));
  assert.ok(!csv.includes('NaN') && !csv.includes('Infinity'));
  assert.equal(exportFileName('Табель: октябрь/2026?'), 'Табель  октябрь 2026');
  assert.throws(() => createCsv({ columns: ['A'], rows: [[1, 2]] }), /структура/);
});

test('monthly timesheet keeps every calendar day, absence marks, zero values and separates employee facts from group totals', () => {
  const person = { id: 'p', type: 'person', name: 'Сотрудник', children: [], totalDays: 1, totalHours: 8, normHours: 160, days: { '2026-02-01': { hours: 8, actualHours: 9 }, '2026-02-02': { hours: 0, type: 'vacation' }, '2026-02-03': { hours: 0 }, '2026-02-04': { hours: 0, isWeekend: true } } };
  const dept = { ...person, id: 'd', type: 'department', name: 'Отдел', children: [person] };
  const org = { ...person, id: 'o', type: 'organization', name: 'Компания', children: [dept] };
  const [sheet, groups] = timesheetSheets([org], [{ personId: 'p', date: '2026-02-05', arrival: '08:00', hours: null, source: 'hikcentral' }], 2026, 2, 'Фильтр');
  assert.equal(sheet.columns.length, 34);
  assert.equal(sheet.rows.length, 2);
  assert.deepEqual(sheet.rows[0].slice(0, 8), ['Сотрудник', 'Компания', 'Отдел', 8, 'О', 0, 'В', 'Проверить']);
  assert.equal(sheet.rows[1][sheet.columns.length - 2], 8);
  assert.equal(sheet.rows[1][5], 0);
  assert.equal(groups.rows.length, 2);
  assert.equal(sheet.rowKinds[1], 'total');
});

test('attendance export masks ineligible delays and preserves event direction and missing measurements', () => {
  const day = { personName: 'Сотрудник', organizationName: 'Компания', departmentName: 'Отдел', date: '2026-10-23', firstEntry: '08:00', lastExit: null, isWorking: false, lateMin: 20, earlyLeaveMin: 10, workedMin: null, status: 'review', flags: [{label: 'Не закрыт'}], events: [{time: '08:00', direction: 'unknown', device: 'Турникет'}] };
  const [sheet, events] = attendanceSheets([day], 'Октябрь');
  assert.equal(sheet.rows[0][6], null);
  assert.equal(sheet.rows[0][10], null);
  assert.equal(sheet.rows[0][11], null);
  assert.equal(sheet.rows[0][12], 'Требует проверки');
  assert.equal(events.rows[0][5], 'Не определено');
});

test('financial exports reconcile filtered advances and use the same data for transactions and totals', () => {
  const [sheet, entries] = advanceSheets([{ document: {type:'ADVANCE', subject:'Аванс', amount:1000, person:{name:'Сотрудник'}, endDate:'2026-10-23T00:00:00Z'}, issued:800, expenses:200, returned:100, balance:500, overdue:false, entries:[{date:'2026-10-20',kind:'ISSUE',amount:'800'}] }]);
  assert.deepEqual(sheet.rows[1].slice(3, 8), [1000,800,200,100,500]);
  assert.equal(sheet.rows[0][8], '2026-10-23');
  assert.equal(entries.rows[0][2], 'Выдача');
  assert.equal(entries.rows[0][3], 800);
});
