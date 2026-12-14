import type { Document } from '../api/documents';

const text = (value: unknown) => typeof value === 'string' ? value : '';
const validDate = (value: unknown) => text(value) && Number.isFinite(Date.parse(text(value))) ? text(value) : undefined;
export const workflowDateTime = (value?: string | null) => value && validDate(value)
  ? new Date(value).toLocaleString('ru-RU', { timeZone: 'Asia/Qyzylorda', dateStyle: 'short', timeStyle: 'short' }) : 'Дата не указана';

export interface WorkflowEvent {
  key: string;
  title: string;
  actor: string;
  role: string;
  date?: string;
  reason?: string;
  step?: number;
  cycle: number;
  route: string[];
  routeComplete?: boolean;
  actingFor?: string;
}

export function documentProgress(doc: Document, now = new Date()) {
  const steps = [...(doc.approvalSteps || [])].sort((a, b) => a.position - b.position);
  const pending = ['На подпись автора', 'На подпись', 'На согласовании'].includes(doc.status) && !doc.rejected;
  const refused = doc.status === 'Отказано';
  const returned = !refused && (doc.status === 'Отклонено' || doc.rejected);
  const completed = !returned && ['Подписан', 'Завершено'].includes(doc.status);
  const current = pending ? steps.find(step => step.userId === doc.approverId && step.state === 'pending') : undefined;
  let cycle = 0;
  const events: WorkflowEvent[] = [{ key: 'created', title: 'Документ создан', actor: doc.author?.name || 'Автор', role: doc.author?.role || '', date: validDate(doc.createdAt), cycle: 0, route: [] }];
  for (const [index, value] of (Array.isArray(doc.signatures) ? doc.signatures : []).entries()) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const action = text(value.action);
    if (!action) continue;
    const submitted = action === 'Отправлено на подпись';
    if (submitted) cycle++;
    const route = Array.isArray(value.route) ? value.route.flatMap(step => {
      if (!step || typeof step !== 'object' || Array.isArray(step)) return [];
      const name = text((step as Record<string, unknown>).name);
      return name ? [name] : [];
    }) : [];
    events.push({ key: `history-${index}`, title: submitted ? (cycle > 1 ? 'Повторно отправлен на согласование' : 'Отправлен на согласование') : action === 'Возвращено на исправление' || (action === 'Отклонено' && !refused) ? 'Возвращён на исправление' : action === 'Подписано ЭЦП' ? 'Подписан ЭЦП' : action,
      actor: text(value.user) || 'Участник не указан', role: text(value.role), date: validDate(value.date),
      reason: text(value.reason) || undefined, step: typeof value.step === 'number' ? value.step : undefined, cycle,
      route: route.length ? route : submitted && text(value.approver) ? [text(value.approver)] : [],
      routeComplete: route.length > 0,
      actingFor: value.actingFor && typeof value.actingFor === 'object' ? text((value.actingFor as Record<string, unknown>).name) || undefined : undefined,
    });
  }
  const latestReturn = [...events].reverse().find(event => event.title === 'Возвращён на исправление');
  const reason = returned ? latestReturn?.reason || text(doc.data?.reason) : undefined;
  const owner = returned || (!pending && !completed) ? doc.author?.name || 'Автор' : pending ? doc.approvalAccess?.deputy?.name || current?.user.name || doc.approver?.name || 'Ответственный не указан' : undefined;
  const dueAt = current ? validDate(current.dueAt) : undefined;
  return {
    steps, current, pending, returned, completed, owner, reason, dueAt,
    overdue: !!dueAt && Date.parse(dueAt) < now.getTime(),
    nextAction: doc.status === 'На подпись автора' ? 'Автор подписывает зафиксированный документ ЭЦП. После проверки подписи заявление автоматически поступит руководителю отдела.' : returned ? 'Автор исправляет замечания и повторно отправляет документ на согласование.' : completed ? 'Согласование завершено. Документ доступен для просмотра и скачивания.' : pending ? (owner === 'Ответственный не указан' ? 'Проверьте назначение согласующего: ответственный не указан.' : 'Текущий согласующий проверяет документ и подписывает его либо возвращает с замечаниями.') : 'Автор заполняет документ. Маршрут определяется автоматически; первой требуется подпись автора.',
    events,
  };
}
