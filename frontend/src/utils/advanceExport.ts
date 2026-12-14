import type { AdvanceLedger } from '../api/operations';
import type { ExportSheet } from './tableExport';
import { documentTitle } from './documentSubjects.ts';

export const advanceKinds: Record<string, string> = { ISSUE: 'Выдача', EXPENSE: 'Расход', RETURN: 'Возврат' };
export function advanceSheets(items: AdvanceLedger[]): ExportSheet[] {
  const totals = items.reduce((s, i) => [s[0] + (i.document.amount ?? 0), s[1] + i.issued, s[2] + i.expenses, s[3] + i.returned, s[4] + i.balance], [0, 0, 0, 0, 0]);
  return [{
    name: 'Авансы', description: 'Суммы в тенге. Остаток = выдано − подтверждённые расходы − возвраты.', freezeColumns: 2,
    columns: ['Документ', 'Сотрудник', 'Статус', 'Запрошено, ₸', 'Выдано, ₸', 'Расходы, ₸', 'Возвращено, ₸', 'Остаток, ₸', 'Срок отчёта', 'Просрочен'],
    columnFormats: ['text', 'text', 'text', 'money', 'money', 'money', 'money', 'money', 'date', 'text'],
    rows: [...items.map(i => [documentTitle(i.document), i.document.person?.name, i.document.status, i.document.amount, i.issued, i.expenses, i.returned, i.balance, i.document.endDate?.slice(0, 10), i.overdue]), ['Итого', '', '', ...totals, null, null]],
    rowKinds: [...items.map(() => 'data' as const), 'total'],
  }, {
    name: 'Операции', description: 'Фактические операции по авансам выбранной выборки.',
    columns: ['Документ', 'Дата', 'Вид', 'Сумма, ₸', 'Основание', 'Ответственный'],
    rows: items.flatMap(i => i.entries.map(e => [documentTitle(i.document), e.date, advanceKinds[e.kind] || e.kind, Number(e.amount), e.note, e.createdByName])),
  }];
}
