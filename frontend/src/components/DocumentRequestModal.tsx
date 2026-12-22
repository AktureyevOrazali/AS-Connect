import { Save as ActionSaveIcon, X as ActionXIcon } from '../icons';
import { ActionButton } from './ActionButton';
import { calendarDays, personnelRequestKinds, personnelRequestText } from '../utils/hrDocuments';
import { useCallback, useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { isAxiosError } from 'axios';
import { DialogShell } from './DialogShell';
import { EmployeeOptions } from './EmployeeDirectory';
import { departmentsApi } from '../api/departments';
import { peopleApi } from '../api/people';
import {
  documentsApi,
  type DocumentType,
  type Document,
  type CreateDocumentDto,
  type CreateDocumentLineDto,
  type CreateDocumentAttachmentDto,
} from '../api/documents';
import { uploadApi } from '../api/upload';
import { useAuthStore } from '../store/auth';
import type { Person, Department } from '../types';
import { ChevronRight, ClipboardList, FileText, Paperclip, Plus, Trash2, Send, Wallet } from '../icons';
import './DocumentWorkflow.css';
import { getMissingTemplateFields, letterTemplates, renderTemplate } from '../utils/documentTemplates';
import { resolveDocumentSubject } from '../utils/documentSubjects';
import { SubmissionChecklist } from './SubmissionChecklist';
import type { SubmissionIssue } from '../api/documents';
import { localSubmissionIssues, submissionFocusTarget } from '../utils/documentSubmission';
import { useFormDraft } from '../hooks/useFormDraft';
import { FormDraftBanner } from './FormDraftBanner';
import { isRequestDraft, type RequestDraft } from '../utils/formDrafts';
import { DraftVersionConflict, verifyDraftRecovery } from '../utils/draftRecovery';
import { PersonnelRequestPaper } from './PersonnelRequestPaper';
import { attachmentName } from '../utils/attachmentName';

function RequestShell({ inline, ...props }: ComponentProps<typeof DialogShell> & { inline: boolean }) {
  if (!inline) return <DialogShell {...props} />;
  return <section className="document-compose">{props.children}</section>;
}

function renderMarkedTemplate(content: string, values: Record<string, string>, fields: { key: string; label: string }[]): ReactNode[] {
  const labelsByKey = new Map(fields.map(field => [field.key, field.label]));
  const parts: ReactNode[] = [];
  const tokens = /\{\{([^}]+)\}\}/g;
  let offset = 0;
  let match: RegExpExecArray | null;
  while ((match = tokens.exec(content))) {
    if (match.index > offset) parts.push(<span key={`text-${offset}`}>{content.slice(offset, match.index)}</span>);
    const key = match[1].trim();
    const value = values[key]?.trim();
    parts.push(<mark key={`${key}-${match.index}`} className={value ? 'template-value-filled' : 'template-value-missing'}>{value || `Заполните: ${labelsByKey.get(key) || key}`}</mark>);
    offset = tokens.lastIndex;
  }
  if (offset < content.length) parts.push(<span key={`text-${offset}`}>{content.slice(offset)}</span>);
  return parts;
}

function readTemplateValues(document?: Document): Record<string, string> {
  const saved = document?.data?.templateValues;
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
  return Object.fromEntries(Object.entries(saved).map(([key, value]) => [key, String(value ?? '')]));
}

const labels = {
  LETTER: 'Служебное письмо',
  ADVANCE: 'Аванс',
  LEAVE: 'Заявление',
  TRIP: 'Командировка',
  HR_CHANGE: 'Кадровое изменение',
};
const requestTypes = [
  { value: 'LETTER', icon: FileText },
  { value: 'ADVANCE', icon: Wallet },
  { value: 'LEAVE', icon: ClipboardList },
] as const;

export function DocumentRequestModal({
  isOpen,
  onClose,
  onSaved,
  initialType,
  document: existing,
  inline = false,
  initialIssues = [],
}: {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (document: Document) => void;
  initialType?: DocumentType;
  document?: Document;
  inline?: boolean;
  initialIssues?: SubmissionIssue[];
}) {
  const user = useAuthStore((state) => state.user);
  const requestHeading = useRef<HTMLElement>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [approvers, setApprovers] = useState<
    Awaited<ReturnType<typeof documentsApi.approvers>>
  >([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [serverIssues, setServerIssues] = useState<SubmissionIssue[]>(initialIssues);
  const [loadFailed, setLoadFailed] = useState(false);
  const [createdId, setCreatedId] = useState(existing?.id || '');
  const identity = useRef({ owner: user?.id || '', scope: existing ? `request:edit:${existing.id}` : `request:new:${initialType || 'choose'}` });
  const [clientDraftKey, setClientDraftKey] = useState(existing?.clientDraftKey || crypto.randomUUID());
  const [baseVersion, setBaseVersion] = useState(existing?.updatedAt);
  const [serverConflict, setServerConflict] = useState<{ id: string; message: string } | null>(null);
  const [type, setType] = useState<DocumentType>(existing?.type || initialType || 'LETTER');
  const [typeChosen, setTypeChosen] = useState(!!existing || !!initialType);
  const [personId, setPersonId] = useState(
    existing?.personId || user?.personId || '',
  );
  const [departmentId, setDepartmentId] = useState(
    existing?.departmentId || '',
  );
  const [approverId, setApproverId] = useState(existing?.approverId || '');
  const [secondApproverId, setSecondApproverId] = useState('');
  const [subject, setSubject] = useState(existing?.subject || '');
  const savedTemplateValues = readTemplateValues(existing);
  const hasSavedTemplateValues = !!existing?.data?.templateValues && typeof existing.data.templateValues === 'object' && !Array.isArray(existing.data.templateValues);
  const [comment, setComment] = useState(
    typeof existing?.data?.requestExtra === 'string' ? existing.data.requestExtra : hasSavedTemplateValues && typeof existing?.data?.templateExtra === 'string'
      ? existing.data.templateExtra
      : existing?.comment || '',
  );
  const [templateId, setTemplateId] = useState(hasSavedTemplateValues ? String(existing?.data?.template || '') : '');
  const [templateValues, setTemplateValues] = useState<Record<string, string>>(savedTemplateValues);
  const [amount, setAmount] = useState(
    existing?.amount ? String(existing.amount) : '',
  );
  const [region, setRegion] = useState(String(existing?.data?.region || ''));
  const [kind, setKind] = useState(String(existing?.data?.kind || 'отпуск'));
  const [startDate, setStartDate] = useState(
    existing?.startDate?.slice(0, 10) || '',
  );
  const [endDate, setEndDate] = useState(existing?.endDate?.slice(0, 10) || '');
  const [lines, setLines] = useState<CreateDocumentLineDto[]>(
    existing?.lines?.map((line) => ({
      lineType: line.lineType,
      name: line.name,
      personId: line.personId,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      totalAmount: line.totalAmount,
      comment: line.comment,
    })) || [],
  );
  const [attachments, setAttachments] = useState<CreateDocumentAttachmentDto[]>(
    existing?.attachments || [],
  );
  const fileInput = useRef<HTMLInputElement>(null);
  const changeLines: typeof setLines = value => { setServerIssues([]); setLines(value); };
  const changeAttachments: typeof setAttachments = value => { setServerIssues([]); setAttachments(value); };
  const templateFieldRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const draftValue: RequestDraft = { type, typeChosen, personId, departmentId, approverId, secondApproverId, subject, comment, templateId, templateValues, amount, region, kind, startDate, endDate, lines: lines.map(line => ({ ...line, personId: line.personId || undefined, unitPrice: line.unitPrice ?? undefined, totalAmount: line.totalAmount ?? undefined })), attachments };
  const draft = useFormDraft({ owner: identity.current.owner, scope: identity.current.scope, enabled: isOpen && !loading && !loadFailed && !!user?.id && identity.current.owner === user.id, value: draftValue, clientKey: clientDraftKey, serverId: createdId || undefined, baseVersion, validate: isRequestDraft, onRestore: async record => {
    try { await verifyDraftRecovery(record, identity.current.owner); }
    catch (error) { if (error instanceof DraftVersionConflict) setServerConflict({ id: error.documentId, message: error.message }); throw error; }
    const value = record.data;
    setType(value.type); setTypeChosen(value.typeChosen); setPersonId(value.personId); setDepartmentId(value.departmentId); setApproverId(value.approverId); setSecondApproverId(value.secondApproverId);
    setSubject(value.subject); setComment(value.comment); setTemplateId(value.templateId); setTemplateValues(value.templateValues); setAmount(value.amount); setRegion(value.region); setKind(value.kind); setStartDate(value.startDate); setEndDate(value.endDate); setLines(value.lines); setAttachments(value.attachments);
    setCreatedId(record.serverId || ''); setBaseVersion(record.baseVersion); setClientDraftKey(record.clientKey); setServerConflict(null);
  } });
  useEffect(() => { if (user?.id && user.id !== identity.current.owner) onClose(); }, [user?.id, onClose]);
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setLoadFailed(false);
    try {
      const [p, d, a] = await Promise.all([
        peopleApi.getAll(),
        departmentsApi.getAll(),
        documentsApi.approvers(),
      ]);
      const permitted =
        user?.role === 'NONE'
          ? p.filter((person) => person.id === user.personId)
          : p;
      setPeople(permitted);
      setDepartments(d);
      setApprovers(a);
      const own = p.find(
        (person) => person.id === (existing?.personId || user?.personId),
      );
      if (own) setDepartmentId((prev) => prev || own.departmentId || '');
    } catch {
      setError('Не удалось загрузить данные.');
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [user?.role, user?.personId, existing?.personId]);
  useEffect(() => {
    if (isOpen) void load();
  }, [isOpen, load]);
  const selectedTemplate = type === 'LETTER' ? letterTemplates.find(template => template.id === templateId) : undefined;
  const displaySubject = resolveDocumentSubject(type, subject, kind);
  const missingTemplateFields = selectedTemplate
    ? getMissingTemplateFields(selectedTemplate.fields, templateValues)
    : [];
  const focusIssue = (issue: SubmissionIssue) => {
    if (issue.field.startsWith('template.')) { templateFieldRefs.current[issue.field.slice(9)]?.focus(); return; }
    const id = submissionFocusTarget(issue.field);
    if (id) document.getElementById(type === 'ADVANCE' && issue.field === 'endDate' ? 'request-due' : id)?.focus();
  };
  const saving = useRef(false);
  const templateBody = selectedTemplate
    ? renderTemplate(selectedTemplate.content, Object.fromEntries(selectedTemplate.fields.map(field => [field.key, templateValues[field.key] || ''])))
    : '';
  const finalComment = selectedTemplate
    ? [templateBody, comment.trim()].filter(Boolean).join('\n\n')
    : type === 'LEAVE' ? personnelRequestText(kind, startDate, endDate, comment) : comment.trim();
  const clientIssues = localSubmissionIssues({ type, personId, departmentId, subject: type === 'LETTER' ? subject : displaySubject, comment: finalComment, amount, startDate, endDate, kind, route: [], authorId: user?.id, lines, attachments, payment: type === 'LETTER' && (selectedTemplate?.id || existing?.data?.template) === 'payment', missingFields: missingTemplateFields });
  const displayedIssues = [...(attempted ? clientIssues : []), ...serverIssues];
  const invalid = (field: string) => displayedIssues.some(issue => issue.field === field);
  const save = async (send: boolean) => {
    if (pending || uploading || loading || saving.current || draft.blocked || serverConflict) return;
    if (send) {
      setAttempted(true);
      if (clientIssues.length) { setServerIssues([]); focusIssue(clientIssues[0]); return; }
    } else if (!personId || !departmentId) { setError('Выберите сотрудника и подразделение.'); return; }
    saving.current = true;
    setPending(true);
    setError('');
    try {
      const changes = {
        subject: resolveDocumentSubject(type, subject, kind),
        comment: finalComment,
        amount:
          type === 'ADVANCE'
            ? Number(amount)
            : lines.length
              ? lines.reduce(
                  (sum, line) =>
                    sum +
                    (line.totalAmount ??
                      (line.quantity || 1) * (line.unitPrice || 0)),
                  0,
                )
              : type === 'LETTER' && amount.trim() ? Number(amount) : undefined,
        startDate:
          type === 'LEAVE' && kind === 'другое' ? null : startDate || null,
        endDate:
          type === 'LEAVE' && ['другое', 'увольнение'].includes(kind) ? null : endDate || null,
        data: {
          ...(existing?.data || {}),
          ...(['LETTER', 'ADVANCE', 'TRIP'].includes(type) ? { region: region.trim() } : {}),
          ...(selectedTemplate ? {
            template: selectedTemplate.id,
            templateValues: Object.fromEntries(selectedTemplate.fields.map(field => [field.key, templateValues[field.key] || ''])),
            templateExtra: comment.trim(),
          } : {}),
          ...(type === 'LEAVE' ? { kind, requestExtra: comment.trim(), requestTemplateVersion: '2', organizationName: departments.find(department => department.id === departmentId)?.organization?.name || '' } : {}),
        },
        lines,
        attachments,
      };
      const dto: CreateDocumentDto = {
        clientDraftKey,
        type,
        personId,
        departmentId,
        ...changes,
      };
      let saved = createdId
        ? await documentsApi.update(createdId, { ...changes, expectedUpdatedAt: baseVersion })
        : await documentsApi.create(dto);
      if (saved.draftReused) { draft.checkpoint({ serverId: saved.id, baseVersion: baseVersion || '' }); setServerConflict({ id: saved.id, message: 'Этот черновик уже сохранён на сервере. Откройте его актуальную версию.' }); draft.pause(); return; }
      setCreatedId(saved.id);
      setBaseVersion(saved.updatedAt);
      if (draft.checkpoint({ serverId: saved.id, baseVersion: saved.updatedAt }) === 'conflict') return;
      if (send) {
        const check = await documentsApi.preflight(saved.id);
        if (!check.ready) { setServerIssues(check.issues); return; }
        saved = await documentsApi.submit(saved.id);
      }
      draft.clear();
      onSaved(saved);
      onClose();
    } catch (err) {
      if (isAxiosError(err) && err.response?.status === 409) { if (createdId && baseVersion) draft.checkpoint({ serverId: createdId, baseVersion }); setServerConflict({ id: createdId || existing?.id || '', message: String(err.response.data?.message || 'Черновик изменён в другой вкладке.') }); draft.pause(); return; }
      if (isAxiosError(err) && Array.isArray(err.response?.data?.issues)) setServerIssues(err.response.data.issues);
      else setError(
        isAxiosError(err)
          ? err.response?.data?.message || 'Не удалось сохранить документ.'
          : 'Не удалось сохранить документ.',
      );
    } finally {
      setPending(false);
      saving.current = false;
    }
  };
  const requestTitle = existing ? 'Редактирование документа' : typeChosen ? type === 'LETTER' ? 'Новое служебное письмо' : type === 'LEAVE' ? displaySubject : labels[type] : 'Создать документ';
  const dialogTitle = <b ref={requestHeading} tabIndex={-1}>{requestTitle}</b>;
  const chooseType = (value: DocumentType) => {
    setType(value);
    setTypeChosen(true);
    requestAnimationFrame(() => requestHeading.current?.focus({ preventScroll: true }));
  };
  if (!isOpen || identity.current.owner !== user?.id) return null;
  return (
    <RequestShell
      inline={inline}
      isOpen
      onClose={() => {
        if (!pending && !uploading) onClose();
      }}
      title={inline ? requestTitle : dialogTitle}
      className={`modal request-modal${!typeChosen ? ' request-type-step' : type === 'LEAVE' ? ' request-application' : ''}`}
    >
      <form noValidate onChangeCapture={() => setServerIssues([])}
        id={!inline ? 'document-request-form' : undefined}
        className={inline ? 'compose-form' : undefined}
        onSubmit={(event) => {
          event.preventDefault();
          void save(true);
        }}
      >
        {inline && <div className="compose-head"><h2>{requestTitle}</h2><div className="compose-head-actions">
          <ActionButton icon={<ActionXIcon size={18} />} type="button" className="btn btn-light btn-sm" disabled={pending || uploading} onClick={onClose}>Отмена</ActionButton>
          <ActionButton icon={<ActionSaveIcon size={18} />} type="button" className="btn btn-light btn-sm" disabled={!typeChosen || pending || loading || uploading || draft.blocked || !!serverConflict} onClick={() => void save(false)}>Сохранить</ActionButton>
          <ActionButton type="submit" className="btn btn-primary btn-sm" disabled={!typeChosen || pending || loading || uploading || draft.blocked || !!serverConflict}><Send size={14} />{pending ? 'Сохраняем…' : 'Подготовить к своей подписи'}</ActionButton>
        </div></div>}
        <div className="modal-body">
          <FormDraftBanner draft={draft} serverConflict={serverConflict} />
          <fieldset className="draft-fields" disabled={draft.blocked || !!serverConflict || pending || uploading}>
          {displayedIssues.length > 0 && <SubmissionChecklist issues={displayedIssues} onSelect={focusIssue} />}
          {error && (
            <div className="notice" role="alert">
              {error}
              {loadFailed && (
                <button
                  type="button"
                  className="link"
                  onClick={() => void load()}
                >
                  Повторить
                </button>
              )}
            </div>
          )}
          {!typeChosen ? <div className="form-group type-first-step">
            <label htmlFor="request-type">Тип документа</label>
            <select id="request-type" value="" onChange={event => chooseType(event.target.value as DocumentType)}>
              <option value="" disabled>Выберите тип</option>
              {requestTypes.map(({ value }) => <option value={value} key={value}>{labels[value]}</option>)}
            </select>
            <div className="request-type-list" role="group" aria-label="Тип документа">
              {requestTypes.map(({ value, icon: Icon }) => <button type="button" key={value} onClick={() => chooseType(value)}>
                <span><Icon size={19} aria-hidden="true" /></span>{labels[value]}<ChevronRight size={16} aria-hidden="true" />
              </button>)}
            </div>
          </div> : <>
          {type === 'LETTER' && !hasSavedTemplateValues && <div className="letter-template-picker"><h3>Шаблон письма</h3><div>{letterTemplates.map(template => <button type="button" key={template.id} className={templateId === template.id ? 'selected' : ''} disabled={pending} aria-pressed={templateId === template.id} onClick={() => { setServerIssues([]); if (templateId !== template.id) setTemplateValues({}); setTemplateId(template.id); setSubject(template.subject); }}><b>{template.title}</b></button>)}</div></div>}
          {selectedTemplate && <section className="template-fields" aria-label={`Данные шаблона «${selectedTemplate.title}»`}><div className="template-fields-heading"><b>Данные для письма</b></div><div className="template-fields-grid">{selectedTemplate.fields.map(field => <div className="form-group template-field" key={field.key}><label htmlFor={`template-${selectedTemplate.id}-${field.key}`}>{field.label}</label><input id={`template-${selectedTemplate.id}-${field.key}`} ref={node => { templateFieldRefs.current[field.key] = node; }} value={templateValues[field.key] || ''} onChange={event => setTemplateValues(current => ({ ...current, [field.key]: event.target.value }))} disabled={pending} aria-invalid={attempted && missingTemplateFields.some(missing => missing.key === field.key)} /></div>)}</div></section>}
          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="request-person">Сотрудник</label>
              <select
                id="request-person" aria-invalid={invalid('personId')}
                value={personId}
                disabled={pending || !!createdId || user?.role === 'NONE'}
                onChange={(event) => {
                  setPersonId(event.target.value);
                  setDepartmentId(
                    people.find((p) => p.id === event.target.value)
                      ?.departmentId || '',
                  );
                }}
              >
                <option value="">Выберите сотрудника</option>
                <EmployeeOptions people={people} />
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="request-department">Подразделение</label>
              <select
                id="request-department" aria-invalid={invalid('departmentId')}
                value={departmentId}
                disabled={pending || !!createdId || user?.role === 'NONE'}
                onChange={(event) => {
                  setDepartmentId(event.target.value);
                  setPersonId('');
                }}
              >
                <option value="">Выберите подразделение</option>
                {departments.map((department) => (
                  <option key={department.id} value={department.id}>
                    {department.name}
                  </option>
                ))}
              </select>
            </div>
            {(type === 'LETTER' ||
              (type === 'LEAVE' && kind === 'другое') ||
              (type !== 'LEAVE' && !!existing?.subject)) && (
              <div className="form-group full">
                <label htmlFor="request-subject">Тема</label>
                <input
                  id="request-subject" aria-invalid={invalid('subject')}
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  maxLength={200}
                  disabled={pending}
                />
              </div>
            )}
            {(['LETTER', 'ADVANCE', 'TRIP'].includes(type)) && <div className="form-group"><label htmlFor="request-region">Регион расходов</label><input id="request-region" value={region} onChange={e => setRegion(e.target.value)} placeholder="Область / регион для аналитики" /></div>}
          {(type === 'ADVANCE' || (type === 'LETTER' && !lines.length && existing?.amount != null)) && (
              <div className="form-group">
                <label htmlFor="request-amount">Сумма, ₸</label>
                <input
                  id="request-amount" aria-invalid={invalid('amount')}
                  type="number"
                  min={type === 'ADVANCE' ? '0.01' : '0'}
                  step="0.01"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  disabled={pending}
                />
              </div>
            )}
            {type === 'ADVANCE' && (
              <div className="form-group">
                <label htmlFor="request-due">Срок возврата</label>
                <input
                  id="request-due" aria-invalid={invalid('endDate')}
                  type="date"
                  value={endDate}
                  onChange={(event) => setEndDate(event.target.value)}
                  disabled={pending}
                />
              </div>
            )}
            {type === 'LEAVE' && (
              <>
                <div className="form-group full">
                  <label htmlFor="request-kind">Вид заявления</label>
                  <select
                    id="request-kind"
                    value={kind}
                    onChange={(event) => {
                      setKind(event.target.value);
                      if (event.target.value === 'увольнение') setEndDate('');
                      if (event.target.value === 'другое') {
                        setStartDate('');
                        setEndDate('');
                      }
                    }}
                    disabled={pending}
                  >
                    {Object.entries(personnelRequestKinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
                {kind !== 'другое' && (
                  <>
                    <div className="form-group">
                      <label htmlFor="request-start">{kind === 'увольнение' ? 'Дата увольнения' : 'Начало'}</label>
                      <input
                        id="request-start" aria-invalid={invalid('startDate')}
                        type="date"
                        value={startDate}
                        onChange={(event) => setStartDate(event.target.value)}
                        disabled={pending}
                      />
                    </div>
                    {kind !== 'увольнение' && <div className="form-group">
                      <label htmlFor="request-end">Окончание</label>
                      <input
                        id="request-end" aria-invalid={invalid('endDate')}
                        type="date"
                        min={startDate}
                        value={endDate}
                        onChange={(event) => setEndDate(event.target.value)}
                        disabled={pending}
                      />
                    </div>}
                    {['отпуск', 'без содержания'].includes(kind) && calendarDays(startDate, endDate) > 0 && <p className="full request-days">Календарных дней: {calendarDays(startDate, endDate)}</p>}
                  </>
                )}
              </>
            )}
            <div className="form-group full">
              <label htmlFor="request-comment">
                {type === 'ADVANCE'
                  ? 'Назначение аванса'
                  : type === 'LEAVE' && kind !== 'другое'
                    ? 'Основание и дополнительные сведения'
                    : selectedTemplate ? 'Дополнительный текст' : 'Содержание'}
              </label>
              <textarea
                id="request-comment" aria-invalid={invalid('comment')}
                rows={type === 'LEAVE' ? 3 : inline ? 4 : 6}
                value={comment}
                placeholder={selectedTemplate ? 'При необходимости добавьте детали' : undefined}
                maxLength={10000}
                onChange={(event) => setComment(event.target.value)}
                disabled={pending}
              />
            </div>
          </div>
          {type === 'LETTER' && (
            <details className="request-extra" open={lines.length > 0}>
              <summary>
                Расходы {lines.length > 0 && `· ${lines.length}`}
              </summary>
              <div className="request-lines" id="request-lines" tabIndex={-1}>
                {lines.map((line, index) => (
                  <div key={index} className="request-line">
                    <select
                      aria-label={`Тип строки ${index + 1}`}
                      value={line.lineType}
                      disabled={pending}
                      onChange={(event) =>
                        changeLines(
                          lines.map((item, i) =>
                            i === index
                              ? {
                                  ...item,
                                  lineType: event.target.value as
                                    'ITEM' | 'PERSON',
                                }
                              : item,
                          ),
                        )
                      }
                    >
                      <option value="ITEM">Позиция</option>
                      <option value="PERSON">Сотрудник</option>
                    </select>
                    {line.lineType === 'PERSON' && (
                      <select
                        aria-label={`Сотрудник строки ${index + 1}`}
                        value={line.personId || ''}
                        onChange={(event) =>
                          changeLines(
                            lines.map((item, i) =>
                              i === index
                                ? { ...item, personId: event.target.value }
                                : item,
                            ),
                          )
                        }
                      >
                        <option value="">Сотрудник</option>
                        <EmployeeOptions people={people} />
                      </select>
                    )}
                    <input
                      aria-label={`Наименование строки ${index + 1}`}
                      aria-invalid={invalid(`lines.${index}`)}
                      placeholder="Наименование"
                      value={line.name}
                      disabled={pending}
                      onChange={(event) =>
                        changeLines(
                          lines.map((item, i) =>
                            i === index
                              ? { ...item, name: event.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                    <input
                      aria-label={`Сумма строки ${index + 1}`}
                      aria-invalid={invalid(`lines.${index}`)}
                      type="number"
                      min="0"
                      value={line.totalAmount ?? ''}
                      placeholder="Сумма"
                      disabled={pending}
                      onChange={(event) =>
                        changeLines(
                          lines.map((item, i) =>
                            i === index
                              ? {
                                  ...item,
                                  totalAmount: Number(event.target.value),
                                  unitPrice: undefined,
                                }
                              : item,
                          ),
                        )
                      }
                    />
                    <ActionButton
                      type="button"
                      className="btn btn-light"
                      aria-label={`Удалить строку ${index + 1}`}
                      disabled={pending}
                      onClick={() =>
                        changeLines(lines.filter((_, i) => i !== index))
                      }
                    >
                      <Trash2 size={15} />
                    </ActionButton>
                  </div>
                ))}
                <ActionButton
                  type="button"
                  className="btn btn-light btn-sm"
                  disabled={pending}
                  onClick={() =>
                    changeLines([
                      ...lines,
                      { lineType: 'ITEM', name: '', quantity: 1 },
                    ])
                  }
                >
                  <Plus size={14} />
                  Добавить строку
                </ActionButton>
              </div>
            </details>
          )}
          <section className="request-attachments" id="request-attachments" aria-labelledby="request-attachments-title" tabIndex={-1} aria-invalid={invalid('attachments')}>
            <input
              ref={fileInput}
              type="file"
              hidden
              onChange={async (event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (!file) return;
                if (file.size > 20 * 1024 * 1024) {
                  setError('Максимальный размер файла — 20 МБ.');
                  return;
                }
                setUploading(true);
                try {
                  const uploaded = await uploadApi.upload(file);
                  changeAttachments((prev) => [...prev, uploaded]);
                } catch {
                  setError('Не удалось загрузить файл.');
                } finally {
                  setUploading(false);
                }
              }}
            />
            <div className="request-attachments-header">
              <h4 id="request-attachments-title">Вложения</h4>
              <ActionButton
                type="button"
                className="btn btn-light btn-sm"
                disabled={pending || uploading}
                onClick={() => fileInput.current?.click()}
              >
                <Paperclip size={15} />
                {uploading ? 'Загрузка…' : 'Прикрепить файл'}
              </ActionButton>
            </div>
            {attachments.map((file, index) => (
              <span className="request-file" key={`${file.fileName}-${index}`}>
                <span>{attachmentName(file.originalName)}</span>
                <button
                  type="button"
                  aria-label={`Убрать ${attachmentName(file.originalName)}`}
                  disabled={pending}
                  onClick={() =>
                    changeAttachments(attachments.filter((_, i) => i !== index))
                  }
                >
                  <Trash2 size={13} />
                </button>
              </span>
            ))}
          </section>
          </>}
          </fieldset>
        </div>
      {!inline && <div className="modal-foot">
    <ActionButton icon={<ActionXIcon size={18} />} type="button" className="btn btn-light btn-sm" disabled={pending || uploading} onClick={onClose}>Отмена</ActionButton>
    <ActionButton icon={<ActionSaveIcon size={18} />} type="button" className="btn btn-light btn-sm" disabled={!typeChosen || pending || loading || uploading || draft.blocked || !!serverConflict} onClick={() => void save(false)}>Сохранить</ActionButton>
    <ActionButton type="submit" form="document-request-form" className="btn btn-primary btn-sm" disabled={!typeChosen || pending || loading || uploading || draft.blocked || !!serverConflict}><Send size={14} />{pending ? 'Сохраняем…' : 'Подготовить к своей подписи'}</ActionButton>
  </div>}
      {typeChosen && (inline || type === 'LEAVE') && <aside className="compose-preview"><span className="compose-preview-label">Предпросмотр документа</span>{type === 'LEAVE' ? <PersonnelRequestPaper kind={kind} organization={departments.find(department => department.id === departmentId)?.organization?.name} employee={people.find(person => person.id === personId)?.name} text={finalComment} /> : <article className="compose-paper"><header><b>AS-Connect</b><span>{labels[type]}</span></header><p className="compose-recipient">Кому: {approvers.find(person => person.role === 'MANAGER' && person.person?.departmentId === departmentId)?.name || 'руководитель вашего отдела'}<br />От: {people.find(person => person.id === personId)?.name || 'выберите сотрудника'}<br />{departments.find(department => department.id === departmentId)?.name}</p><h3>{displaySubject}</h3><div className="compose-text">{selectedTemplate ? <>{renderMarkedTemplate(selectedTemplate.content, templateValues, selectedTemplate.fields)}{comment.trim() && <><br /><br />{comment.trim()}</>}</> : finalComment || 'Содержание появится здесь по мере заполнения.'}</div>{amount && <p><b>Сумма: {Number(amount).toLocaleString('ru')} ₸</b></p>}{startDate && <p>Период: {startDate} — {endDate}</p>}{lines.length > 0 && <p>Расходов: {lines.length} · {lines.reduce((sum, line) => sum + (line.totalAmount ?? (line.quantity || 1) * (line.unitPrice || 0)), 0).toLocaleString('ru')} ₸</p>}<footer>Автор: {user?.name}<br />Вложений: {attachments.length}</footer></article>}</aside>}
      </form>
    </RequestShell>
  );
}
