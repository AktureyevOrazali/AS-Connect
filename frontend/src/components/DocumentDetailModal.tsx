import { Download as ActionDownloadIcon, Pencil as ActionPencilIcon, Upload as ActionUploadIcon, X as ActionXIcon } from '../icons';
import { ActionButton } from './ActionButton';
import { documentTitle } from '../utils/documentSubjects';
import { isTestSignature } from '../utils/documentVerification';
import { DocumentApprovalProgress } from './DocumentApprovalProgress';
import { documentProgress, workflowDateTime } from '../utils/documentProgress';
import { DialogShell } from './DialogShell';
import { EmployeeName, EmployeeTableRows } from './EmployeeDirectory';
import { useEffect, useRef, useState } from 'react';
import { isAxiosError } from 'axios';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { documentsApi, type Document } from '../api/documents';
import { DocumentRequestModal } from './DocumentRequestModal';
import { HrOrderModal } from './HrOrderModal';
import { canManageHrDocuments } from '../utils/documentRegister';
import { DocumentPaper } from './DocumentPaper';
import { SubmissionChecklist } from './SubmissionChecklist';
import { TripModal } from './TripModal';
import type { SubmissionIssue } from '../api/documents';
import { signWithNCALayer, downloadBase64 } from '../utils/ncalayer';
import { cmsFromFile } from '../utils/cms';
import './DocumentWorkflow.css';
import { useAuthStore } from '../store/auth';
import { formatDate, formatCurrency } from '../utils/format';
import {
  CheckCircle2,
  XCircle,
  Paperclip,
  User,
  Package,
} from '../icons';

interface DocumentDetailModalProps {
  document: Document;
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
}

const typeLabels: Record<string, string> = {
  LETTER: 'Служебное письмо',
  ADVANCE: 'Аванс',
  LEAVE: 'Заявление',
  TRIP: 'Командировка',
  HR_CHANGE: 'Кадровое изменение',
};

const statusClass = (d: Document) => {
  if (d.rejected) return 'status-red';
  if (['Завершено', 'Подписан'].includes(d.status)) return 'status-green';
  if (['На подпись автора', 'На согласовании', 'На подпись'].includes(d.status))
    return 'status-yellow';
  return 'status-blue';
};

const tripCosts = [
  ['daily', 'Суточные'],
  ['stay', 'Проживание'],
  ['transport', 'Проезд'],
  ['taxi', 'Такси'],
  ['fuel', 'ГСМ'],
  ['office', 'Канцтовары'],
] as const;

export function DocumentDetailModal({
  document: root, isOpen, onClose, onSaved,
}: DocumentDetailModalProps) {
  const user = useAuthStore(state => state.user);
  const client = useQueryClient();
  const [selectedId, setSelectedId] = useState(root.id);
  useEffect(() => setSelectedId(root.id), [root.id]);
  const linked = useQuery({ queryKey: ['document-linked', user?.id, selectedId], queryFn: () => documentsApi.getById(selectedId), enabled: isOpen && selectedId !== root.id });
  const refresh = () => { void client.invalidateQueries({ queryKey: ['document-linked'] }); onSaved(); };
  if (selectedId !== root.id && !linked.data) return <DialogShell isOpen={isOpen} onClose={onClose} title="Документы" className="modal modal-lg"><div className="modal-body">{linked.isError ? <><p role="alert">Не удалось открыть связанный документ.</p><button className="btn btn-light" onClick={() => setSelectedId(root.id)}>Назад</button></> : <p role="status">Загружаем документ…</p>}</div></DialogShell>;
  return <DocumentDetailContent key={selectedId} document={selectedId === root.id ? root : linked.data!} isOpen={isOpen} onClose={onClose} onSaved={refresh} onOpenDocument={setSelectedId} />;
}

function DocumentDetailContent({
  document: doc,
  isOpen,
  onClose,
  onSaved,
  onOpenDocument,
}: DocumentDetailModalProps & { onOpenDocument: (id: string) => void }) {
  const { user } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [showReject, setShowReject] = useState(false);
  const [decision, setDecision] = useState<'return' | 'reject'>('return');
  const [orderEditing, setOrderEditing] = useState<Document | null>(null);
  const [error, setError] = useState('');
  const rejectionField = useRef<HTMLTextAreaElement>(null);
  const financial = ['LETTER', 'ADVANCE', 'TRIP'].includes(doc.type);
  const tripEmployees =
    doc.type === 'TRIP' && Array.isArray(doc.data?.employees)
      ? doc.data.employees.filter(
          (item): item is Record<string, unknown> =>
            !!item && typeof item === 'object',
        )
      : [];

  const canSubmit =
    doc.authorId === user?.id &&
    ['Создано', 'Черновик', 'Отклонено'].includes(doc.status);
  const orderWaitsForStatement = !!doc.sourceDocument && doc.status === 'На подпись' && doc.sourceDocument.status !== 'Подписан';
  const canSign =
    !orderWaitsForStatement &&
    (doc.approvalAccess?.canAct ?? doc.approverId === user?.id) &&
    ['На подпись', 'На подпись автора'].includes(doc.status) &&
    ['NONE', 'ADMIN', 'DIRECTOR', 'DEPUTY', 'BRANCH_DIRECTOR', 'MANAGER', 'ACCOUNTING', 'HR'].includes(
      user?.role || '',
    );
  const canReject = doc.status === 'На подпись' && ((doc.approvalAccess?.canAct ?? doc.approverId === user?.id) || user?.role === 'DIRECTOR');
  const hrStep = doc.approvalSteps?.find(step => step.position === 3 && step.state === 'signed' && step.user.role === 'HR');
  const canCreateOrder = canManageHrDocuments(user) && doc.type === 'LEAVE' && ['отпуск', 'без содержания', 'увольнение'].includes(String(doc.data?.kind)) && ['Подготовка приказа', 'На подпись', 'Подписан'].includes(doc.status) && !!hrStep && (user?.role === 'DIRECTOR' || [hrStep.userId, hrStep.actedById].includes(user?.id));
  const related = doc.sourceDocument || doc.personnelOrder;
  const [submissionErrors, setSubmissionErrors] = useState<SubmissionIssue[]>([]);
  const preflight = useQuery({ queryKey: ['document-preflight', user?.id, doc.id, doc.updatedAt], queryFn: () => documentsApi.preflight(doc.id), enabled: canSubmit, retry: false, staleTime: 10_000 });
  useEffect(() => setSubmissionErrors([]), [doc.updatedAt]);
  const [payload, setPayload] = useState<Awaited<
    ReturnType<typeof documentsApi.signing>
  > | null>(null);
  const [editing, setEditing] = useState(false);
  const cmsInput = useRef<HTMLInputElement>(null);
  const hasSigning = !!doc.signing;
  const failure = (err: unknown) =>
    isAxiosError(err)
      ? err.response?.data?.message || 'Не удалось выполнить действие.'
      : err instanceof Error
        ? err.message
        : 'Не удалось выполнить действие.';
  useEffect(() => {
    let active = true;
    setPayload(null);
    if (hasSigning)
      documentsApi
        .signing(doc.id)
        .then(value => { if (active) setPayload(value); })
        .catch(() => { if (active) setError('Не удалось загрузить версию для подписи.'); });
    return () => { active = false; };
  }, [doc.id, doc.updatedAt, canSubmit, hasSigning]);

  const handleSubmit = async () => {
    setLoading(true);
    setError('');
    try {
      await documentsApi.submit(doc.id);
      onSaved();
      if (doc.type !== 'HR_CHANGE') onClose();
    } catch (err) {
      if (isAxiosError(err) && Array.isArray(err.response?.data?.issues)) { setSubmissionErrors(err.response.data.issues); void preflight.refetch(); }
      else setError(failure(err));
    } finally {
      setLoading(false);
    }
  };
  const handleSign = async (cms?: string) => {
    if (!payload) return;
    setLoading(true);
    setError('');
    try {
      const signature = cms || (await signWithNCALayer(payload.content));
      await documentsApi.sign(doc.id, signature, payload.hash);
      onSaved();
    } catch (err) {
      setError(failure(err));
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async () => {
    setError('');
    try {
      const { downloadDocumentDocx } = await import('../utils/documentDocx');
      await downloadDocumentDocx(canSubmit ? { ...doc, signing: undefined } : doc, canSubmit ? undefined : payload || undefined);
    } catch (err) { setError(failure(err)); }
  };

  const handleReject = async () => {
    if (!rejectReason.trim()) {
      setError('Укажите причину отклонения');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await documentsApi.reject(doc.id, { reason: rejectReason, decision });
      onSaved();
      onClose();
    } catch (err) {
      setError(failure(err));
    } finally {
      setLoading(false);
    }
  };

  const totalAmount = doc.lines?.length
    ? doc.lines.reduce((sum, line) => {
        const total =
          line.totalAmount ?? (line.unitPrice ?? 0) * (line.quantity ?? 1);
        return sum + total;
      }, 0)
    : (doc.amount ?? 0);
  const progress = documentProgress(doc);

  if (!isOpen) return null;
  if (orderEditing) return <HrOrderModal document={orderEditing} onClose={() => setOrderEditing(null)} onSaved={saved => { setOrderEditing(null); onOpenDocument(saved.id); onSaved(); }} />;
  if (editing) {
    if (doc.type === 'HR_CHANGE') return <HrOrderModal document={doc} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); onSaved(); }} />;
    if (doc.type === 'TRIP') return <TripModal isOpen document={doc} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); onSaved(); }} />;
    return (
      <DocumentRequestModal
        isOpen
        document={doc}
        initialIssues={submissionErrors.length ? submissionErrors : preflight.data?.issues}
        onClose={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          onSaved();
        }}
      />
    );
  }

  return (
    <DialogShell
      isOpen={isOpen}
      onClose={() => {
        if (!loading) onClose();
      }}
      title={
        <>
          <div>
            <h3>
              {doc.type === 'HR_CHANGE' && doc.data?.hrKind ? 'Кадровый приказ' : typeLabels[doc.type] || 'Документ'} №
              {doc.number || doc.id.slice(0, 6)}
            </h3>
            <span className={`status ${statusClass(doc)}`}>{doc.status}</span>
          </div>
        </>
      }
      className={`modal modal-lg workflow-detail ${doc.type === 'TRIP' ? 'trip-detail' : ''}`}
    >
      <div className="modal-body">
        {related && <><div className="document-package-tabs" aria-label="Документы пакета">
          <button className="btn btn-light" aria-pressed={doc.type !== 'HR_CHANGE'} onClick={() => { if (doc.sourceDocument) onOpenDocument(doc.sourceDocument.id); }}>Заявление{doc.sourceDocument ? ` · ${doc.sourceDocument.status}` : ''}</button>
          <button className="btn btn-light" aria-pressed={doc.type === 'HR_CHANGE'} onClick={() => { if (doc.personnelOrder) onOpenDocument(doc.personnelOrder.id); }}>Приказ{doc.personnelOrder ? ` · ${doc.personnelOrder.status}` : ''}</button>
        </div>{doc.status === 'Подписан' && related.status === 'Подписан' && <p className="document-package-status">Оба документа подписаны</p>}</>}
        {doc.status === 'Отказано' && <p role="status" className="notice">Отказано: {String(doc.data?.rejectionReason || doc.data?.reason || 'Смотрите историю согласования')}</p>}
        <div className="document-preview-surface"><DocumentPaper document={doc} signing={payload} /></div>
        {financial && totalAmount > 0 && <div className="document-overview">
          {financial && totalAmount > 0 && <div className="document-overview-amount"><span>Итого</span><strong>{formatCurrency(totalAmount)}</strong></div>}
        </div>}
        {(progress.pending || progress.returned) && <div className={`document-decision-context${progress.returned ? ' is-returned' : ''}`}>
          <span>{progress.returned ? 'Возвращён на исправление' : doc.status === 'На подпись автора' ? 'Ожидает подписи автора' : 'На согласовании'}</span>
          <strong>{progress.returned ? progress.reason || 'Причина не указана' : progress.owner}</strong>
          {progress.current && <small>Этап {progress.current.position} из {progress.steps.length}</small>}
          {progress.pending && progress.dueAt && <small className={progress.overdue ? 'approval-overdue' : undefined}>{progress.overdue ? 'Просрочен · ' : 'До '}{workflowDateTime(progress.dueAt)}</small>}
          {progress.pending && doc.approvalAccess?.deputy && <small>Замещение: основной согласующий — {progress.current?.user.name || doc.approver?.name}</small>}
          {doc.approvalAccess?.actingFor && <small>Вы действуете вместо {doc.approvalAccess.actingFor.name}</small>}
        </div>}
        {error && (
          <div
            className="notice"
            role="alert"
            style={{
              marginBottom: '14px',
              background: 'var(--danger-soft)',
              color: 'var(--danger)',
            }}
          >
            {error}
          </div>
        )}

        <details className="document-disclosure"><summary>Реквизиты документа</summary><div className="doc-detail-grid">
          <div className="doc-detail-card">
            <b>Сотрудник</b>
            <EmployeeName personId={doc.personId} name={doc.person?.name} />
          </div>
          {financial && !!doc.data?.catalogName && (
            <div className="doc-detail-card">
              <b>Вид расхода</b>
              <span>{(doc.data?.catalogName as string) || '—'}</span>
            </div>
          )}
          {(doc.startDate || doc.endDate) && (
            <div className="doc-detail-card">
              <b>{doc.type === 'HR_CHANGE' ? 'Дата действия' : doc.startDate && doc.endDate ? 'Период' : doc.startDate ? 'Дата начала' : 'Срок'}</b>
              <span>{doc.startDate ? formatDate(doc.startDate) : formatDate(doc.endDate!)}{doc.startDate && doc.endDate ? ` — ${formatDate(doc.endDate)}` : ''}</span>
            </div>
          )}
          {doc.destination && (
            <div className="doc-detail-card full">
              <b>Место назначения</b>
              <span>{doc.destination}</span>
            </div>
          )}
          {doc.type === 'LEAVE' && (
            <div className="doc-detail-card">
              <b>Вид заявления</b>
              <span>{String(doc.data?.kind || '—')}</span>
            </div>
          )}
          {doc.type === 'HR_CHANGE' && (!doc.data?.hrKind || doc.data.hrKind === 'SALARY') && (
            <>
              <div className="doc-detail-card">
                <b>Прежний оклад и бонус</b>
                <span>
                  {formatCurrency(
                    Number(doc.data?.oldSalary || 0) +
                      Number(doc.data?.oldBonus || 0),
                  )}
                </span>
              </div>
              <div className="doc-detail-card">
                <b>Новый оклад и бонус</b>
                <span>
                  {formatCurrency(
                    Number(doc.data?.newSalary || 0) +
                      Number(doc.data?.newBonus || 0),
                  )}
                </span>
              </div>
            </>
          )}
          {doc.type === 'ADVANCE' && (
            <div className="doc-detail-card">
              <b>Остаток аванса</b>
              <span>{formatCurrency((doc.amount || 0) - (doc.used || 0))}</span>
            </div>
          )}
          <div className="doc-detail-card"><b>Подразделение</b><span>{doc.department?.name || '—'}</span></div>
          {!!doc.data?.region && <div className="doc-detail-card"><b>Регион</b><span>{String(doc.data.region)}</span></div>}
          <div className="doc-detail-card"><b>Дата создания</b><span>{formatDate(doc.createdAt)}</span></div>
          {doc.approver && <div className="doc-detail-card"><b>Согласующий</b><span>{doc.approver.name}</span></div>}
          {doc.subject && documentTitle(doc) !== doc.subject && <div className="doc-detail-card full"><b>Исходная тема</b><span>{doc.subject}</span></div>}
        </div></details>

        {tripEmployees.length > 0 && (
          <section className="doc-detail-section trip-detail-budget">
            <h4>Участники и бюджет</h4>
            {tripEmployees.map((employee, index) => <details key={index}>
              <summary><EmployeeName interactive={false} personId={String(employee.personId || '')} name={employee.name || employee.personName ? String(employee.name || employee.personName) : undefined} /><strong>{formatCurrency(tripCosts.reduce((sum, [key]) => sum + (Number(employee[key]) || 0), 0))}</strong></summary>
              <div className="trip-detail-employee"><EmployeeName personId={String(employee.personId || '')} /></div>
              <dl>{tripCosts.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{formatCurrency(Number(employee[key]) || 0)}</dd></div>)}</dl>
            </details>)}
          </section>
        )}
        {!!doc.lines?.length && (
          <div className="doc-detail-section">
            <h4>
              <Package size={16} /> Строки документа
            </h4>
            {doc.lines && doc.lines.length > 0 ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Тип</th>
                      <th>Сотрудник / наименование</th>
                      <th>Детализация</th>
                      <th>Кол-во</th>
                      <th>Цена</th>
                      <th>Сумма</th>
                    </tr>
                  </thead>
                  <tbody>
                    <EmployeeTableRows
                      items={doc.lines.filter(
                        (line) => line.lineType === 'PERSON',
                      )}
                      columns={6}
                    >
                      {(line) => {
                        const total =
                          line.totalAmount ??
                          (line.unitPrice ?? 0) * (line.quantity ?? 1);
                        return (
                          <tr key={line.id}>
                            <td>
                              {line.lineType === 'PERSON' ? (
                                <span className="doc-detail-tag person">
                                  <User size={12} /> Сотрудник
                                </span>
                              ) : (
                                <span className="doc-detail-tag item">
                                  <Package size={12} /> Объект
                                </span>
                              )}
                            </td>
                            <td>
                              <EmployeeName
                                personId={line.personId}
                                name={line.person?.name}
                              />
                            </td>
                            <td>
                              {line.lineType === 'PERSON'
                                ? line.name
                                : line.comment || '—'}
                            </td>
                            <td>{line.quantity ?? 1}</td>
                            <td>
                              {line.unitPrice
                                ? `${line.unitPrice.toLocaleString('ru-RU')} ₸`
                                : '—'}
                            </td>
                            <td>
                              <b>{total.toLocaleString('ru-RU')} ₸</b>
                            </td>
                          </tr>
                        );
                      }}
                    </EmployeeTableRows>
                    {doc.lines
                      .filter((line) => line.lineType !== 'PERSON')
                      .map((line) => (
                        <tr key={line.id}>
                          <td>
                            <span className="doc-detail-tag item">
                              <Package size={12} /> Объект
                            </span>
                          </td>
                          <td>{line.name}</td>
                          <td>{line.comment || '—'}</td>
                          <td>{line.quantity ?? 1}</td>
                          <td>
                            {line.unitPrice
                              ? `${line.unitPrice.toLocaleString('ru-RU')} ₸`
                              : '—'}
                          </td>
                          <td>
                            <b>
                              {(
                                line.totalAmount ??
                                (line.unitPrice ?? 0) * (line.quantity ?? 1)
                              ).toLocaleString('ru-RU')}{' '}
                              ₸
                            </b>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="letter-empty">Нет строк</p>
            )}
          </div>
        )}

        {!!doc.attachments?.length && (
          <div className="doc-detail-section">
            <h4>
              <Paperclip size={16} /> Вложения
            </h4>
            {doc.attachments && doc.attachments.length > 0 ? (
              <ul className="letter-attachment-list">
                {doc.attachments.map((a) => (
                  <li key={a.id}>
                    <a href={a.path} target="_blank" rel="noopener noreferrer">
                      {a.originalName}
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="letter-empty">Нет вложений</p>
            )}
          </div>
        )}

        <section className="document-audit" aria-label="Согласование и подписи">
          <DocumentApprovalProgress document={doc} />
          {doc.signing?.verifiedAt && <details className="document-disclosure"><summary>{isTestSignature(doc.signing.serialNumber) ? 'Имитация подписи' : 'Электронная подпись'} · {formatDate(doc.signing.verifiedAt)}</summary><section className="signature-stamp"><CheckCircle2 size={18} aria-hidden="true" /><div className="signature-stamp-content"><div className="signature-stamp-main"><b>{isTestSignature(doc.signing.serialNumber) ? 'Имитация подписи' : 'Подписано ЭЦП'}</b><span>{workflowDateTime(doc.signing.verifiedAt)}</span></div><strong>{doc.signing.signerName}</strong>{!isTestSignature(doc.signing.serialNumber) && <small>Сертификат: {doc.signing.serialNumber || '—'}</small>}<small>SHA-256: {doc.signing.hash}</small></div></section></details>}
          {!doc.signing?.verifiedAt && doc.signedAt && <p className="document-signing-date">Подписан: {workflowDateTime(doc.signedAt)}</p>}
        </section>

        {canSubmit && (
          <div className="workflow-controls">
            <SubmissionChecklist issues={submissionErrors.length ? submissionErrors : preflight.data?.issues || []} pending={preflight.isPending} unavailable={preflight.isError} ready={preflight.data?.ready} onRetry={() => { setSubmissionErrors([]); void preflight.refetch(); }} onSelect={issue => { if (issue.field === 'route') document.getElementById('detail-approver')?.focus(); else setEditing(true); }} />
            {!!preflight.data?.route.length && <details className="document-disclosure"><summary>Маршрут после отправки</summary><ol>{preflight.data.route.map((person, index) => <li key={person.id}>{index + 1}. {person.name}</li>)}</ol></details>}
          </div>
        )}
        {canSign && (
          <div className="workflow-controls">
            {!payload ? (
              <p role="status">Загружаем документ для подписи…</p>
            ) : (
              <>
                <details className="workflow-frozen document-disclosure">
                  <summary>Версия для подписи</summary>
                  <pre>
                    {(() => {
                      try {
                        const snapshot = JSON.parse(
                          new TextDecoder().decode(
                            Uint8Array.from(atob(payload.content), (char) =>
                              char.charCodeAt(0),
                            ),
                          ),
                        ) as Record<string, unknown>;
                        return [
                          `${typeLabels[String(snapshot.type)] || 'Документ'} · ${snapshot.number || doc.id.slice(0, 6)}`,
                          String(snapshot.subject || ''),
                          `Сотрудник: ${snapshot.employee}`,
                          `Подразделение: ${snapshot.department}`,
                          `Автор: ${snapshot.author}`,
                          `Сейчас подписывает: ${user?.name || ''}`,
                          '',
                          String(snapshot.comment || ''),
                          ...(snapshot.amount
                            ? [
                                `Сумма: ${formatCurrency(Number(snapshot.amount))}`,
                              ]
                            : []),
                          ...(snapshot.startDate
                            ? [`С: ${formatDate(String(snapshot.startDate))}`]
                            : []),
                          ...(snapshot.endDate
                            ? [`По: ${formatDate(String(snapshot.endDate))}`]
                            : []),
                          ...(snapshot.destination
                            ? [`Место: ${snapshot.destination}`]
                            : []),
                          ...(Array.isArray(snapshot.lines)
                            ? snapshot.lines.map(
                                (line) =>
                                  `${line.name} · ${formatCurrency(Number(line.total || 0))}`,
                              )
                            : []),
                          ...(() => {
                            const data = snapshot.data as { employees?: Record<string, unknown>[]; region?: string } | undefined;
                            return [
                              ...(data?.region ? [`Регион: ${data.region}`] : []),
                              ...(Array.isArray(data?.employees) ? data.employees.flatMap((employee, index) => [
                                `Участник ${index + 1}: ${employee.name || employee.personName || employee.personId || ''}`,
                                ...tripCosts.map(([key, label]) => `${label}: ${formatCurrency(Number(employee[key]) || 0)}`),
                                `Итого по участнику: ${formatCurrency(tripCosts.reduce((sum, [key]) => sum + (Number(employee[key]) || 0), 0))}`,
                              ]) : []),
                            ];
                          })(),
                          ...(Array.isArray(snapshot.attachments)
                            ? snapshot.attachments.map(
                                (file) => `Вложение: ${file.name}`,
                              )
                            : []),
                        ].join('\n');
                      } catch {
                        return 'Не удалось прочитать версию. Скачайте документ для просмотра.';
                      }
                    })()}
                  </pre>
                </details>
                {!payload.verificationConfigured && (
                  <div className="notice" role="status">
                    Проверка ЭЦП не настроена.
                  </div>
                )}
                <details className="document-disclosure"><summary>Подписать через ezSigner</summary><div className="workflow-sign-actions">
                  <ActionButton icon={<ActionDownloadIcon size={18} />}
                    className="btn btn-light btn-sm"
                    onClick={() =>
                      downloadBase64(
                        payload.content,
                        payload.fileName,
                        'application/json',
                      )
                    }
                  >
                    1. Скачать оригинал JSON
                  </ActionButton>
                  <a
                    className="btn btn-light btn-sm"
                    href="https://ezsigner.kz/#/signCMS"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    2. Подписать в ezSigner
                  </a>
                  <ActionButton icon={<ActionUploadIcon size={18} />}
                    className="btn btn-light btn-sm"
                    disabled={loading || !payload.verificationConfigured}
                    onClick={() => cmsInput.current?.click()}
                  >
                    3. Загрузить CMS
                  </ActionButton>
                </div></details>
                <input
                  ref={cmsInput}
                  type="file"
                  accept=".cms,.p7s,.p7b,.sig,.pem"
                  hidden
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (!file) return;
                    if (file.size > 180000) {
                      setError('Файл подписи слишком большой.');
                      return;
                    }
                    try {
                      const bytes = new Uint8Array(await file.arrayBuffer());
                      const cms = cmsFromFile(bytes);
                      await handleSign(cms);
                    } catch (err) {
                      setError(failure(err));
                    }
                  }}
                />
              </>
            )}
          </div>
        )}
        {payload?.cms && !isTestSignature(doc.signing?.serialNumber) && (
          <details className="document-disclosure"><summary>Файлы электронной подписи</summary><div className="workflow-proof">
            <button
              className="link"
              onClick={() =>
                downloadBase64(
                  payload.cms!,
                  `${doc.number || doc.id}.cms`,
                  'application/pkcs7-mime',
                )
              }
            >
              Скачать ЭЦП
            </button>
            <button
              className="link"
              onClick={() =>
                downloadBase64(
                  payload.content,
                  payload.fileName,
                  'application/json',
                )
              }
            >
              Оригинал для проверки (JSON)
            </button>
          </div></details>
        )}

        {showReject && (
          <div className="doc-detail-section">
            <h4>
              <XCircle size={16} /> {decision === 'return' ? 'Что нужно исправить' : 'Причина отказа'}
            </h4>
            <textarea
              ref={rejectionField}
              aria-label={decision === 'return' ? 'Что нужно исправить' : 'Причина отказа'}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Укажите причину..."
              maxLength={2000}
            />
          </div>
        )}
      </div>

      <div className="modal-foot">
        <button type="button" className="btn btn-light" disabled={loading || (hasSigning && !payload)} onClick={() => void handleDownload()}>Скачать DOCX</button>
        {canSubmit && (doc.type !== 'HR_CHANGE' || canManageHrDocuments(user)) && ['LETTER', 'ADVANCE', 'LEAVE', 'TRIP', 'HR_CHANGE'].includes(doc.type) && (
          <ActionButton icon={<ActionPencilIcon size={18} />}
            className="btn btn-light"
            disabled={loading}
            onClick={() => setEditing(true)}
          >
            Редактировать
          </ActionButton>
        )}
        {canReject && !showReject && (
          <ActionButton type="button" className="btn btn-light" disabled={loading} onClick={() => { setDecision('return'); setShowReject(true); requestAnimationFrame(() => rejectionField.current?.focus()); }}>Вернуть</ActionButton>
        )}
        {canReject && !showReject && (
          <ActionButton
            type="button"
            className="btn btn-danger"
            onClick={() => {
              setDecision('reject');
              setShowReject(true);
              requestAnimationFrame(() => rejectionField.current?.focus());
            }}
            disabled={loading}
          >
            <XCircle size={14} /> Отклонить
          </ActionButton>
        )}
        {showReject && (
          <ActionButton icon={<ActionXIcon size={18} />}
            type="button"
            className="btn btn-danger"
            onClick={handleReject}
            disabled={loading || !rejectReason.trim()}
          >
            {loading ? 'Сохраняем…' : decision === 'return' ? 'Вернуть на исправление' : 'Отклонить окончательно'}
          </ActionButton>
        )}
        {showReject && (
          <ActionButton icon={<ActionXIcon size={18} />}
            type="button"
            className="btn btn-light"
            onClick={() => {
              setShowReject(false);
              setError('');
            }}
          >
            Отменить отклонение
          </ActionButton>
        )}
        {canSubmit && (
          <ActionButton
            type="button"
            className="btn btn-primary"
            onClick={handleSubmit}
            disabled={loading || preflight.isPending || preflight.isError || !preflight.data?.ready || submissionErrors.length > 0}
          >
            <CheckCircle2 size={14} />{' '}
            {loading ? 'Отправляем…' : doc.type === 'HR_CHANGE' ? 'Подготовить приказ к подписи' : 'Подготовить к своей подписи'}
          </ActionButton>
        )}
        {canSign && !showReject && (
          <ActionButton
            className="btn btn-primary"
            onClick={() => void handleSign()}
            disabled={loading || !payload?.verificationConfigured}
          >
            <CheckCircle2 size={14} />
            {loading ? 'Подписание…' : doc.type === 'HR_CHANGE' && doc.status === 'На подпись автора' && doc.sourceDocumentId ? 'Подписать и отправить директору' : doc.type === 'HR_CHANGE' ? 'Подписать приказ' : doc.type === 'LEAVE' ? 'Подписать заявление' : 'Подписать ЭЦП'}
          </ActionButton>
        )}
        {canCreateOrder && !showReject && <ActionButton className="btn btn-primary" disabled={loading} onClick={async () => {
          setLoading(true); setError('');
          try { const order = await documentsApi.createPersonnelOrder(doc.id); onSaved(); if (['Черновик', 'Создано', 'Отклонено'].includes(order.status)) setOrderEditing(order); else onOpenDocument(order.id); }
          catch (err) { setError(failure(err)); } finally { setLoading(false); }
        }}>{doc.personnelOrder ? 'Открыть приказ' : 'Создать приказ'}</ActionButton>}
        {orderWaitsForStatement && canReject && !showReject && <ActionButton className="btn btn-primary" onClick={() => onOpenDocument(doc.sourceDocument!.id)}>К подписи заявления</ActionButton>}
      </div>
    </DialogShell>
  );
}
