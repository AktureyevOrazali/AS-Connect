import type { TimesheetSummaryNode, TimesheetRecord } from '../types';
import type { ExportCell, ExportSheet } from './tableExport';
import { parseTimesheetRecord } from './timesheetRecord.ts';
import { sumTimesheet } from './timesheet.ts';

const marks: Record<string, string> = { vacation: 'О', отпуск: 'О', sick: 'Б', больничный: 'Б', trip: 'К', командировка: 'К', absence: 'НН', неявка: 'НН' };

/** Employee facts and group totals live on separate sheets to avoid double counting. */
export function timesheetSheets(nodes: TimesheetSummaryNode[], records: TimesheetRecord[], year: number, month: number, description: string): ExportSheet[] {
  const period = `${year}-${String(month).padStart(2, '0')}`;
  const dates = Array.from({ length: new Date(year, month, 0).getDate() }, (_, i) => `${period}-${String(i + 1).padStart(2, '0')}`);
  const byDay = new Map(records.map(r => { const parsed = parseTimesheetRecord(r); return [`${parsed.personId}/${parsed.date}`, { ...parsed, source: r.source }] as const; }));
  const rows: ExportCell[][] = [];
  const groups: ExportCell[][] = [];
  const walk = (items: TimesheetSummaryNode[], organization = '', department = '') => items.forEach(node => {
    const daily = dates.map(date => {
      const info = node.days[date];
      if (node.type !== 'person') return info?.hours ?? null;
      const record = byDay.get(`${node.id}/${date}`);
      if (info?.absence) return info.hours ? `О · ${info.hours} ч` : 'О';
      if (info?.hours) return info.hours;
      if (record?.hours == null && (record?.arrival || record?.source === 'hikcentral')) return 'Проверить';
      const mark = marks[(info?.type || '').toLowerCase()];
      if (mark) return mark;
      if (info?.isWeekend || info?.isHoliday) return 'В';
      return info?.hours ?? null;
    });
    if (node.type === 'person') rows.push([node.name, organization, department, ...daily, node.totalDays, node.totalHours, node.normHours]);
    else {
      groups.push([node.type === 'organization' ? 'Организация' : 'Подразделение', node.name, ...daily, node.totalDays, node.totalHours, node.normHours]);
      walk(node.children, node.type === 'organization' ? node.name : organization, node.type === 'department' ? node.name : department);
    }
  });
  walk(nodes);
  const total = sumTimesheet(nodes);
  rows.push(['Итого', '', '', ...dates.map(date => total.days[date]?.hours ?? null), total.totalDays, total.totalHours, total.normHours]);
  const dayLabels = dates.map(date => `${date.slice(8)}\n${new Intl.DateTimeFormat('ru-RU', { weekday: 'short', timeZone: 'UTC' }).format(new Date(date))}`);
  const legend = `${description} · О — отпуск; Б — больничный; К — командировка; НН — неявка; В — выходной/праздник; «Проверить» — неполные проходы. Пустая ячейка — нет данных.`;
  return [{
    name: 'Табель', title: `Табель рабочего времени · ${period}`, description: legend,
    columns: ['Сотрудник', 'Организация', 'Подразделение', ...dayLabels, 'Дней с зачётом', 'Зачтено, ч', 'Норма месяца, ч'], rows,
    columnWidths: [34, 28, 30, ...dates.map(() => 10), 16, 16, 18], freezeColumns: 3,
    rowKinds: rows.map((_, i) => i === rows.length - 1 ? 'total' : 'data'),
  }, {
    name: 'Итоги подразделений', title: `Итоги табеля · ${period}`, description: `${description} · Строки организаций включают подразделения. Не суммируйте разные уровни.`,
    columns: ['Уровень', 'Наименование', ...dayLabels, 'Чел.-дней с зачётом', 'Зачтено, ч', 'Норма месяца, ч'], rows: groups,
    columnWidths: [20, 40, ...dates.map(() => 10), 18, 16, 18], freezeColumns: 2,
    rowKinds: groups.map(row => row[0] === 'Организация' ? 'group' : 'data'),
  }];
}
