import type { AttendanceDay } from '../types/attendance';
import type { ExportSheet } from './tableExport';

export const attendanceStatus = { complete: 'Полные проходы', in_progress: 'День не закрыт', review: 'Требует проверки', no_events: 'Нет проходов' };

export function attendanceSheets(days: AttendanceDay[], description: string): ExportSheet[] {
  return [{
    name: 'Посещаемость', description, freezeColumns: 1,
    columns: ['Сотрудник', 'Организация', 'Подразделение', 'Дата', 'Первый вход', 'Последний выход', 'Работа, мин', 'Обед, мин', 'Перерывы, мин', 'Превышение обеда, мин', 'Опоздание, мин', 'Ранний уход, мин', 'Статус', 'Замечания'],
    rows: days.map(d => [d.personName, d.organizationName, d.departmentName, d.date, d.firstEntry, d.lastExit, d.workedMin, d.lunchMin, d.breakMin, d.lunchExcessMin, d.isWorking && d.firstEntry ? d.lateMin : null, d.isWorking && d.status === 'complete' && d.lastExit ? d.earlyLeaveMin : null, attendanceStatus[d.status], d.flags.map(f => f.label).join('; ')]),
  }, {
    name: 'Журнал проходов', description, freezeColumns: 1,
    columns: ['Сотрудник', 'Организация', 'Подразделение', 'Дата', 'Время', 'Направление', 'Считыватель'],
    rows: days.flatMap(d => d.events.map(e => [d.personName, d.organizationName, d.departmentName, d.date, e.time, e.direction === 'entry' ? 'Вход' : e.direction === 'exit' ? 'Выход' : 'Не определено', e.device])),
  }];
}
