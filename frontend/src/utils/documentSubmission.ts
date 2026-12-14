import type { SubmissionIssue } from '../api/documents';

export function localSubmissionIssues(input: { type: string; personId: string; departmentId: string; subject: string; comment: string; amount: string; startDate: string; endDate: string; kind: string; route: string[]; authorId?: string; lines: { name: string; lineType?: string; personId?: string }[]; attachments: unknown[]; payment: boolean; missingFields: { key: string; label: string }[] }): SubmissionIssue[] {
  const issues: SubmissionIssue[] = [];
  const add = (code: string, field: string, message: string) => issues.push({ code, field, message });
  if (!input.personId) add('person.required', 'personId', 'Выберите сотрудника.');
  if (!input.departmentId) add('department.required', 'departmentId', 'Выберите подразделение.');
  if (input.type === 'LETTER' && !input.subject.trim()) add('subject.required', 'subject', 'Заполните тему письма.');
  if ((['LETTER', 'ADVANCE'].includes(input.type) || (input.type === 'LEAVE' && input.kind === 'другое')) && !input.comment.trim() && !(input.type === 'LETTER' && input.lines.length)) add('comment.required', 'comment', 'Заполните содержание обращения.');
  if (input.type === 'ADVANCE' && (!Number.isFinite(Number(input.amount)) || !(Number(input.amount) > 0) || Math.abs(Number(input.amount) * 100 - Math.round(Number(input.amount) * 100)) > 0.00001)) add('amount.invalid', 'amount', 'Укажите сумму аванса больше нуля с точностью до тиынов.');
  if ((input.type === 'TRIP' || (input.type === 'LEAVE' && input.kind !== 'другое'))) {
    if (!input.startDate) add('date.start', 'startDate', 'Укажите дату начала.');
    if (!input.endDate && input.kind !== 'увольнение') add('date.end', 'endDate', 'Укажите дату окончания.');
  }
  if (input.startDate && input.endDate && input.endDate < input.startDate) add('date.order', 'endDate', 'Дата окончания должна быть не раньше даты начала.');
  if (input.payment && !input.attachments.length) add('attachment.payment', 'attachments', 'Приложите счёт или подтверждающий документ для оплаты.');
  for (const field of input.missingFields) add('template.required', `template.${field.key}`, `Заполните поле «${field.label}».`);
  if (!input.missingFields.length && /\{\{[^}]+\}\}/.test(input.subject + input.comment)) add('template.incomplete', 'comment', 'В тексте остались незаполненные поля шаблона.');
  input.lines.forEach((line, index) => { if (!line.name.trim() || (line.lineType === 'PERSON' && !line.personId)) add('line.required', `lines.${index}`, `Заполните строку ${index + 1} или удалите её.`); });
  return issues;
}

export function submissionFocusTarget(field: string) {
  return ({ personId: 'request-person', departmentId: 'request-department', subject: 'request-subject', comment: 'request-comment', amount: 'request-amount', startDate: 'request-start', endDate: 'request-end', route: 'request-approver', attachments: 'request-attachments', destination: 'request-destination', tripEmployees: 'request-person' } as Record<string, string>)[field] || (field.startsWith('lines.') ? 'request-lines' : undefined);
}
