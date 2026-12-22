import { CircleCheck, CircleAlert, ListChecks } from '../icons';
import type { SubmissionIssue } from '../api/documents';

export function SubmissionChecklist({ issues, pending = false, unavailable = false, ready = false, onSelect, onRetry }: { issues: SubmissionIssue[]; pending?: boolean; unavailable?: boolean; ready?: boolean; onSelect?: (issue: SubmissionIssue) => void; onRetry?: () => void }) {
  return <section className="submission-checklist" data-state={pending ? 'pending' : issues.length || unavailable ? 'warning' : ready ? 'ready' : 'idle'} aria-label="Проверка перед отправкой" aria-live="polite">
    <h4 className="bencho-checklist-heading">{ready ? <CircleCheck size={17} /> : issues.length ? <CircleAlert size={17} /> : <ListChecks size={17} />}Проверка перед отправкой{issues.length > 0 && <span> · {issues.length}</span>}</h4>
    {pending ? <p role="status">Проверяем данные документа…</p> : unavailable ? <p role="alert">Не удалось проверить документ. {onRetry && <button type="button" className="btn btn-light" onClick={onRetry}>Повторить проверку</button>}</p> : issues.length ? <ul>{issues.map((issue, index) => <li key={`${issue.code}-${issue.field}-${index}`}>{onSelect && issue.field !== 'route' ? <button type="button" className="submission-issue-link" onClick={() => onSelect(issue)}>{issue.message}</button> : issue.message}</li>)}</ul> : ready ? <p className="submission-ready" role="status">Документ готов к отправке на согласование.</p> : null}
  </section>;
}
