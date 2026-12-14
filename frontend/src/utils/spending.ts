import type { Document } from '../api/documents';
import type { AdvanceLedger } from '../api/operations';

export const spendingTypes = { TRIP: 'Командировки', LETTER: 'Служебные письма', ADVANCE: 'Авансы' };
export const tripCosts = { daily: 'Суточные', stay: 'Проживание', transport: 'Проезд', taxi: 'Такси', fuel: 'ГСМ', office: 'Канцтовары' };
export const money = (value: unknown): number => Number.isFinite(Number(value)) ? Math.round(Number(value) * 100) / 100 : 0;
export const documentRegion = (doc: Document) => String(doc.data?.region || '').trim() || 'Не указан';
export const documentDay = (doc: Document) => (doc.date || doc.createdAt).slice(0, 10);
export function spendingTrend(docs: Document[], endDay: string) {
  const end = new Date(`${endDay.slice(0, 7)}-01T12:00:00Z`);
  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date(end);
    date.setUTCMonth(date.getUTCMonth() - 5 + index);
    const month = date.toISOString().slice(0, 7);
    const amounts = Object.fromEntries(Object.keys(spendingTypes).map(type => [type, money(docs.filter(doc => doc.type === type && documentDay(doc).slice(0, 7) === month).reduce((sum, doc) => sum + requested(doc), 0))]));
    return { month, label: date.toLocaleDateString('ru-RU', { month: 'short', timeZone: 'UTC' }), amounts };
  });
}
export function isApprovedSpending(doc: Document) {
  return !doc.rejected && ['Подписан', 'Завершено'].includes(doc.status)
    && (!doc.approvalSteps?.length || doc.approvalSteps.every(step => step.state === 'signed'));
}

export function spendingArticles(docs: Document[]) {
  const groups = new Map<string, number>();
  const add = (name: string, amount: number) => groups.set(name, money((groups.get(name) || 0) + amount));
  for (const doc of docs) {
    const total = requested(doc);
    const items: { name: string; amount: number }[] = [];
    if (doc.type === 'TRIP' && Array.isArray(doc.data?.employees)) {
      for (const [key, name] of Object.entries(tripCosts)) {
        items.push({ name, amount: money(doc.data.employees.reduce((sum: number, person: Record<string, unknown>) => sum + Math.max(0, money(person[key])), 0)) });
      }
    } else {
      for (const line of doc.lines || []) items.push({ name: line.name.trim() || 'Прочее', amount: Math.max(0, money(line.totalAmount ?? money(line.quantity) * money(line.unitPrice))) });
    }
    const detailed = money(items.reduce((sum, item) => sum + item.amount, 0));
    // The document total is authoritative; inconsistent historical lines are not added on top.
    if (detailed > total) { add('Без детализации', total); continue; }
    for (const item of items) if (item.amount > 0) add(item.name, item.amount);
    if (total > detailed) add('Без детализации', money(total - detailed));
  }
  return [...groups].map(([name, amount]) => ({ name, amount })).filter(item => item.amount > 0).sort((a, b) => b.amount - a.amount);
}
export function inPeriod(day: string, from: string, to: string) { return (!from || day >= from) && (!to || day <= to); }
export function requested(doc: Document) {
  return money(doc.amount ?? doc.lines?.reduce((sum, line) => sum + money(line.totalAmount ?? money(line.quantity) * money(line.unitPrice)), 0));
}
export function groupSpending(docs: Document[], key: (doc: Document) => string, identity: (doc: Document) => string = key) {
  const groups = new Map<string, { name: string; count: number; amount: number }>();
  for (const doc of docs) {
    const name = key(doc);
    const id = identity(doc);
    const item = groups.get(id) || { name, count: 0, amount: 0 };
    item.count++;
    item.amount = money(item.amount + requested(doc));
    groups.set(id, item);
  }
  return [...groups.values()].sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'ru'));
}

export function departmentSpending(docs: Document[]) {
  const groups = new Map<string, { id: string; name: string; count: number; amount: number; amounts: Record<keyof typeof spendingTypes, number> }>();
  for (const doc of docs) {
    if (!(doc.type in spendingTypes)) continue;
    const id = doc.departmentId || '';
    const row = groups.get(id) || { id, name: doc.department?.name || 'Не указано', count: 0, amount: 0, amounts: { TRIP: 0, LETTER: 0, ADVANCE: 0 } };
    const amount = requested(doc);
    row.count++;
    row.amount = money(row.amount + amount);
    const type = doc.type as keyof typeof spendingTypes;
    row.amounts[type] = money(row.amounts[type] + amount);
    groups.set(id, row);
  }
  return [...groups.values()].sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'ru'));
}
// Operations use their own dates, including operations for earlier applications.
export function periodOperations(ledgers: AdvanceLedger[], from: string, to: string) {
  return ledgers.reduce((sum, ledger) => {
    for (const entry of ledger.entries) {
      if (!inPeriod(entry.date.slice(0, 10), from, to)) continue;
      if (entry.kind === 'ISSUE') sum.issued = money(sum.issued + money(entry.amount));
      if (entry.kind === 'EXPENSE') sum.expenses = money(sum.expenses + money(entry.amount));
      if (entry.kind === 'RETURN') sum.returned = money(sum.returned + money(entry.amount));
    }
    return sum;
  }, { issued: 0, expenses: 0, returned: 0 });
}

export function expenseDocuments(ledgers: AdvanceLedger[], from: string, to: string): Document[] {
  return ledgers.flatMap(ledger => ledger.entries.filter(entry => entry.kind === 'EXPENSE' && inPeriod(entry.date.slice(0, 10), from, to)).map(entry => ({
    ...ledger.document, id: `${ledger.document.id}:${entry.id}`, amount: money(entry.amount), date: entry.date,
  })));
}
