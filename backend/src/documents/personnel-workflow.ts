export const jsonFields = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

export function personnelKind(doc: { type: string; data?: unknown }) {
  const kind = jsonFields(doc.data).kind;
  if (doc.type !== 'LEAVE') return null;
  if (['отпуск', 'без содержания'].includes(String(kind))) return 'VACATION';
  return kind === 'увольнение' ? 'DISMISSAL' : null;
}

export function orderBasisIssues(
  order: {
    personId: string;
    departmentId: string;
    startDate: Date | null;
    endDate: Date | null;
    sourceHash?: string | null;
    data?: unknown;
  },
  source: {
    personId: string;
    departmentId: string;
    type: string;
    status: string;
    startDate: Date | null;
    endDate: Date | null;
    data?: unknown;
    signing?: { hash: string } | null;
  },
): string[] {
  const issues: string[] = [];
  const kind = personnelKind(source);
  if (
    !kind ||
    !['Подготовка приказа', 'На подпись', 'Подписан'].includes(source.status)
  )
    issues.push(
      'Заявление ещё не согласовано кадровиком или возвращено на исправление.',
    );
  if (!source.signing || order.sourceHash !== source.signing.hash)
    issues.push('Заявление изменилось. Обновите приказ из заявления.');
  if (
    order.personId !== source.personId ||
    order.departmentId !== source.departmentId ||
    jsonFields(order.data).hrKind !== kind
  )
    issues.push('Приказ не соответствует сотруднику или виду заявления.');
  if (
    order.startDate?.getTime() !== source.startDate?.getTime() ||
    (kind === 'VACATION' &&
      order.endDate?.getTime() !== source.endDate?.getTime())
  )
    issues.push('Даты приказа должны совпадать с заявлением.');
  if (
    kind === 'VACATION' &&
    jsonFields(order.data).leaveKind !== jsonFields(source.data).kind
  )
    issues.push('Вид отпуска должен совпадать с заявлением.');
  return issues;
}
