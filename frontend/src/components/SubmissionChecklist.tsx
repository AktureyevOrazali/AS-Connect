import { CircleCheck, CircleAlert, ListChecks } from 'lucide-react';
import type { SubmissionIssue } from '../api/documents';

export function SubmissionChecklist({ issues, pending = false, unavailable = false, ready = false, onSelect, onRetry }: { issues: SubmissionIssue[]; pending?: boolean; unavailable?: boolean; ready?: boolean; onSelect?: (issue: SubmissionIssue) => void; onRetry?: () => void }) {
  return <section className="submission-checklist" aria-label="Проверка перед отправкой" aria-live="polite">
    <h4 className="bencho-checklist-heading">{ready ? <CircleCheck size={17} /> : issues.length ? <CircleAlert size={17} /> : <ListChecks size={17} />}Проверка перед отправкой{issues.length > 0 && <span> · {issues.length}</span>}</h4>
    {pending ? <p role="status">Проверяем данные документа…</p> : unavailable ? <p role="alert">Не удалось проверить документ. {onRetry && <button type="button" className="btn btn-light" onClick={onRetry}>Повторить проверку</button>}</p> : issues.length ? <><p>Исправьте перед отправкой:</p><ul>{issues.map((issue, index) => <li key={`${issue.code}-${issue.field}-${index}`}>{onSelect ? <button type="button" className="submission-issue-link" onClick={() => onSelect(issue)}>{issue.message}</button> : issue.message}</li>)}</ul></> : ready ? <p className="submission-ready" role="status">Документ готов к отправке на согласование.</p> : <p>Основные поля заполнены. Даты и вложения проверим при отправке.</p>}
  </section>;
}
