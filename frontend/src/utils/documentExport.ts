import { documentTitle } from './documentSubjects';
import type { Document } from '../api/documents';
import type { ExportSheet } from './tableExport';

const labels = { LETTER: 'Письмо', ADVANCE: 'Аванс', LEAVE: 'Заявление', TRIP: 'Командировка', HR_CHANGE: 'Кадровое изменение' };
export function documentExport(documents: Document[]): ExportSheet {
  const hasHr = documents.some(doc => doc.type === 'HR_CHANGE');
  return {
    name: 'Документы',
    columns: ['Тип', 'Номер', 'Тема', 'Сотрудник', 'Подразделение', 'Сумма, ₸', 'Использовано, ₸', 'Статус', 'Автор', 'Подписант', 'Создан', 'Отправлен на подпись', 'Подписан', 'ЭЦП проверена', 'Начало периода', 'Окончание периода', 'Место назначения', 'Содержание', 'Регион', ...(hasHr ? ['Прежний оклад, ₸', 'Новый оклад, ₸', 'Прежний бонус, ₸', 'Новый бонус, ₸'] : [])],
    rows: documents.map(doc => [labels[doc.type], doc.number || doc.id, documentTitle(doc), doc.person?.name, doc.department?.name, doc.amount, doc.used, doc.status, doc.author?.name, doc.approver?.name, doc.createdAt, doc.submittedAt, doc.signedAt, doc.signing?.verifiedAt ? 'Да' : 'Нет', doc.startDate?.slice(0, 10), doc.endDate?.slice(0, 10), doc.destination, doc.comment, String(doc.data?.region || ''), ...(hasHr ? [number(doc.data?.oldSalary), number(doc.data?.newSalary), number(doc.data?.oldBonus), number(doc.data?.newBonus)] : [])]),
  };
}

const number = (value: unknown) => value == null || value === '' ? undefined : Number.isFinite(Number(value)) ? Number(value) : undefined;

export function documentSheets(documents: Document[]): ExportSheet[] {
  const sheets = [documentExport(documents)];
  const lines = documents.flatMap(doc => (doc.lines || []).map(line => [doc.number || doc.id, documentTitle(doc), line.name, line.person?.name, line.quantity, line.unitPrice, line.totalAmount ?? (line.unitPrice == null ? undefined : line.quantity * line.unitPrice), line.comment]));
  if (lines.length) sheets.push({ name: 'Строки расходов', columns: ['Документ', 'Тема', 'Наименование', 'Сотрудник', 'Количество', 'Цена, ₸', 'Сумма, ₸', 'Комментарий'], rows: lines });
  const hr = documents.filter(doc => doc.type === 'HR_CHANGE');
  if (hr.length) sheets.push({ name: 'Оплата труда', columns: ['Документ', 'Сотрудник', 'Подразделение', 'Прежний оклад, ₸', 'Новый оклад, ₸', 'Прежний бонус, ₸', 'Новый бонус, ₸', 'Дата действия', 'Статус'], rows: hr.map(doc => [doc.number || doc.id, doc.person?.name, doc.department?.name, number(doc.data?.oldSalary), number(doc.data?.newSalary), number(doc.data?.oldBonus), number(doc.data?.newBonus), doc.startDate?.slice(0, 10), doc.status]) });
  return sheets;
}
