import { Pencil as ActionPencilIcon, X as ActionXIcon } from '../icons';
import { ActionButton } from './ActionButton';
import { LoadingSkeleton } from './LoadingSkeleton';
import { attachmentName } from '../utils/attachmentName';
import { documentProgress } from '../utils/documentProgress';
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
import { signWithNCALayer } from '../utils/ncalayer';
import './DocumentWorkflow.css';
import { useAuthStore } from '../store/auth';
import { formatCurrency } from '../utils/format';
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
  if (selectedId !== root.id && !linked.data) return <DialogShell isOpen={isOpen} onClose={onClose} title="Документы" className="modal modal-lg"><div className="modal-body">{linked.isError ? <><p role="alert">Не удалось открыть связанный документ.</p><button className="btn btn-light" onClick={() => setSelectedId(root.id)}>Назад</button></> : <LoadingSkeleton rows={5} label="Загрузка документа" />}</div></DialogShell>;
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
  const hrStep = doc.approvalSteps?.find((step, _, steps) => step.position === steps.length - 1 && step.state === 'signed' && step.user.role === 'HR');
  const canCreateOrder = canManageHrDocuments(user) && doc.type === 'LEAVE' && ['отпуск', 'без содержания', 'увольнение'].includes(String(doc.data?.kind)) && ['Подготовка приказа', 'На подпись', 'Подписан'].includes(doc.status) && !!hrStep && (user?.role === 'DIRECTOR' || [hrStep.userId, hrStep.actedById].includes(user?.id));
  const related = doc.sourceDocument || doc.personnelOrder;
  const [submissionErrors, setSubmissionErrors] = useState<SubmissionIssue[]>([]);
  const preflight = useQuery({ queryKey: ['document-preflight', user?.id, doc.id, doc.updatedAt], queryFn: () => documentsApi.preflight(doc.id), enabled: canSubmit, retry: false, staleTime: 10_000 });
  useEffect(() => setSubmissionErrors([]), [doc.updatedAt]);
  const [payload, setPayload] = useState<Awaited<
    ReturnType<typeof documentsApi.signing>
  > | null>(null);
  const [editing, setEditing] = useState(false);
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
        .catch(() => { if (active) setError('Не удалось загрузить документ.'); });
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
  const handleSign = async () => {
    if (!payload) return;
    setLoading(true);
    setError('');
    try {
      if (payload.testSigningAvailable) await documentsApi.testSign(doc.id, payload.hash);
      else {
        const signature = await signWithNCALayer(payload.content);
        await documentsApi.sign(doc.id, signature, payload.hash);
      }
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
          <div className="document-detail-heading">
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
        {doc.status === 'Отказано' && !!(doc.data?.rejectionReason || doc.data?.reason) && <p role="status" className="notice">{String(doc.data?.rejectionReason || doc.data?.reason)}</p>}
        <div className="document-preview-surface"><DocumentPaper document={doc} signing={payload} /></div>
        {progress.returned && progress.reason && <p role="status" className="notice">{progress.reason}</p>}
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

        {tripEmployees.length > 0 && (
          <section className="doc-detail-section trip-detail-budget">
            <h4>Участники и бюджет</h4>
            <ul className="trip-budget-list">{tripEmployees.map((employee, index) => {
              const costs = tripCosts.flatMap(([key, label]) => Number(employee[key]) ? [{ label, amount: Number(employee[key]) }] : []);
              return <li key={index}>
                <div className="trip-budget-row">
                  <EmployeeName interactive={false} personId={String(employee.personId || '')} name={employee.name || employee.personName ? String(employee.name || employee.personName) : undefined} />
                  <strong>{formatCurrency(costs.reduce((sum, cost) => sum + cost.amount, 0))}</strong>
                </div>
                {costs.length > 0 && <dl>{costs.map(({ label, amount }) => <div key={label}><dt>{label}</dt><dd>{formatCurrency(amount)}</dd></div>)}</dl>}
              </li>;
            })}</ul>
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
          <section className="doc-detail-section document-detail-attachments" aria-label="Вложения">
            <h4>
              Вложения
            </h4>
            {doc.attachments && doc.attachments.length > 0 ? (
              <ul className="letter-attachment-list">
                {doc.attachments.map((a) => (
                  <li key={a.id}>
                    <a href={a.path} target="_blank" rel="noopener noreferrer">
                      <Paperclip size={15} aria-hidden="true" />
                      <span>{attachmentName(a.originalName)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="letter-empty">Нет вложений</p>
            )}
          </section>
        )}

        {canSubmit && (
          <div className="workflow-controls">
            <SubmissionChecklist issues={submissionErrors.length ? submissionErrors : preflight.data?.issues || []} pending={preflight.isPending} unavailable={preflight.isError} ready={preflight.data?.ready} onRetry={() => { setSubmissionErrors([]); void preflight.refetch(); }} onSelect={() => setEditing(true)} />
          </div>
        )}
        {canSign && payload && !payload.testSigningAvailable && !payload.verificationConfigured && (
          <div className="notice" role="status">Проверка ЭЦП не настроена.</div>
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
            disabled={loading || !(payload?.testSigningAvailable || payload?.verificationConfigured)}
          >
            <CheckCircle2 size={14} />
            {loading ? 'Подписание…' : payload?.testSigningAvailable ? 'Подписать (тест)' : doc.type === 'HR_CHANGE' && doc.status === 'На подпись автора' && doc.sourceDocumentId ? 'Подписать и отправить директору' : doc.type === 'HR_CHANGE' ? 'Подписать приказ' : doc.type === 'LEAVE' ? 'Подписать заявление' : 'Подписать ЭЦП'}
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
