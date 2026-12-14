import type { Document } from '../api/documents';
import { documentProgress, workflowDateTime } from '../utils/documentProgress';
import { roleNames } from '../hooks/useSelfProfile';
import { isTestSignature } from '../utils/documentVerification';

export function DocumentApprovalProgress({ document: doc }: { document: Document }) {
  const progress = documentProgress(doc);
  return <section className="approval-progress" aria-label="Ход согласования">
    {!!progress.steps.length && <details className="approval-stages"><summary>Маршрут согласования · {progress.steps.length}</summary><ol>{progress.steps.map(step => {
      const active = progress.current?.id === step.id;
      const state = step.state === 'signed' ? (isTestSignature(step.serialNumber) ? 'Имитация подписи' : 'Подписан ЭЦП') : step.state === 'rejected' ? 'Возвращён на исправление' : active ? 'Ожидает решения' : progress.returned ? 'Не начат · документ возвращён автору' : progress.completed ? 'Нет данных о прохождении этапа' : 'Ожидает предыдущих этапов';
      return <li key={step.id} aria-current={active ? 'step' : undefined} data-state={active ? 'current' : step.state}>
        <b>{step.position}. {step.user.name}</b><span>{roleNames[step.user.role] || step.user.role}</span><strong>{state}</strong>
        {step.startedAt && <small>Начат: {workflowDateTime(step.startedAt)}</small>}
        {step.dueAt && <small>Срок: {workflowDateTime(step.dueAt)}</small>}
        {step.signedAt && <small>Подписан: {workflowDateTime(step.signedAt)}{step.signerName ? ` · ${step.signerName}` : ''}</small>}
        {step.actedBy && step.actedBy.id !== step.userId && <small>Решение принял: {step.actedBy.name}</small>}
      </li>;
    })}</ol></details>}
    <details className="approval-history">
      <summary>История согласования · {progress.events.length}</summary>
      <ol>{progress.events.map(event => <li key={event.key}>
        <div className="approval-event-heading"><b>{event.title}{event.step ? ` · этап ${event.step}` : ''}</b><time dateTime={event.date}>{workflowDateTime(event.date)}</time></div>
        <p>{event.actor}{event.role ? ` · ${roleNames[event.role] || event.role}` : ''}{event.cycle ? ` · попытка ${event.cycle}` : ''}</p>
        {event.actingFor && <p>По замещению: вместо {event.actingFor}</p>}
        {!!event.route.length && <p>{event.routeComplete ? 'Маршрут' : 'Первый согласующий'}: {event.route.join(' → ')}</p>}
        {event.reason && <p className="approval-event-reason">Причина: {event.reason}</p>}
      </li>)}</ol>
    </details>
  </section>;
}
