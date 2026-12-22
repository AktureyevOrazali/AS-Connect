import { PillGlide } from './PillGlide';
import { LoadingSkeleton } from './LoadingSkeleton';
import type { Document } from '../api/documents';
import { useState } from 'react';
import { documentTitle } from '../utils/documentSubjects';
import './DocumentPaper.css';
import { PersonnelRequestPaper } from './PersonnelRequestPaper';
import { DocumentVerificationStamp } from './DocumentVerificationStamp';
import { documentVerificationUrl, isTestSignature } from '../utils/documentVerification';

export function DocumentPaper({ document: current, signing }: { document: Document; signing?: { content: string; hash: string; verificationToken?: string } | null }) {
  const [language, setLanguage] = useState<'ru' | 'kk'>('ru');
  let doc = current;
  if (current.signing && !['Черновик', 'Создано', 'Отклонено'].includes(current.status)) {
    if (!signing || current.signing.hash !== signing.hash) return <LoadingSkeleton rows={6} label="Загрузка зафиксированной версии документа" />;
    try {
      const snapshot = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(signing.content), char => char.charCodeAt(0))));
      if (snapshot.documentId !== current.id) throw new Error('snapshot mismatch');
      doc = { ...current, ...snapshot, person: { ...current.person, name: snapshot.employee }, department: { name: snapshot.department }, author: { name: snapshot.author }, approver: snapshot.approver ? { name: snapshot.approver } : undefined, lines: snapshot.lines?.map((line: Record<string, unknown>, index: number) => ({ ...line, id: String(index), totalAmount: line.total, unitPrice: line.price })) } as Document;
    } catch { return <p role="alert">Не удалось прочитать зафиксированную версию документа.</p>; }
  }
  const data = doc.data || {};
  const bilingual = data.language === 'both' && !!data.textRu && !!data.textKk;
  const kazakh = data.language === 'kk' || (bilingual && language === 'kk');
  const date = (value?: string) => value ? new Date(value).toLocaleDateString('ru-RU', { timeZone: 'Asia/Qyzylorda' }) : '—';
  const verificationUrl = documentVerificationUrl(current, signing, window.location.origin);
  const test = isTestSignature(doc.signing?.serialNumber);
  const signature = doc.signing?.verifiedAt ? `${test ? 'Имитация подписи' : 'Подписано ЭЦП'}: ${doc.signing.signerName || 'подписант'} · ${date(doc.signing.verifiedAt)}` : undefined;
  const verification = verificationUrl && <DocumentVerificationStamp url={verificationUrl} test={test} />;
  if (doc.type === 'LEAVE') return <PersonnelRequestPaper
    kind={String(data.kind || '')}
    organization={String(data.organizationName || doc.department?.organization?.name || '')}
    recipient={String(data.recipientName || '')}
    employee={doc.person?.name || String(data.employeeName || '')}
    text={doc.comment}
    date={doc.date || doc.createdAt ? date(doc.date || doc.createdAt) : undefined}
    signature={signature}
    verification={verification}
  />;
  return <article className="document-paper" aria-label="Печатный вид документа">
    <header><strong>{String(data.organizationName || doc.department?.organization?.name || 'AS-Connect')}</strong><span>{doc.type === 'HR_CHANGE' ? 'БҰЙРЫҚ / ПРИКАЗ' : 'Внутренний документ'}</span></header>
    {bilingual && <PillGlide role="group" className="document-language" aria-label="Язык предпросмотра"><button type="button" aria-pressed={!kazakh} onClick={() => setLanguage('ru')}>РУС</button><button type="button" aria-pressed={kazakh} onClick={() => setLanguage('kk')}>ҚАЗ</button></PillGlide>}
    {doc.type !== 'HR_CHANGE' && <div className="document-paper-recipient">Кому: {String(data.recipientName || 'Директору филиала')}<br />От: {doc.person?.name || String(data.employeeName || '—')}<br />{doc.department?.name}</div>}
    <div className={doc.type === 'HR_CHANGE' ? 'document-order-content' : 'document-paper-content'}><div className="document-paper-content-body">
    <h3>{kazakh && data.titleKk ? String(data.titleKk) : data.titleRu ? String(data.titleRu) : documentTitle(doc)}</h3>
    <div className="document-paper-meta"><span>№ {doc.number || 'не указан'}</span><span>{date(doc.date || doc.createdAt)}</span></div>
    {!!data.city && <p>{String(data.city)}</p>}
    {doc.type === 'HR_CHANGE' && data.templateVersion !== '2' && <p>Сотрудник: <b>{doc.person?.name || String(data.employeeName || '—')}</b><br />Подразделение: {doc.department?.name}</p>}
    <div className="document-paper-text">{bilingual ? String(kazakh ? data.textKk : data.textRu) : doc.comment || String(data.reason || 'Содержание не заполнено.')}</div>
    {doc.type !== 'HR_CHANGE' && doc.startDate && <p>Период: {date(doc.startDate)}{doc.endDate ? ` — ${date(doc.endDate)}` : ''}</p>}
    {doc.type !== 'HR_CHANGE' && doc.amount != null && <p><b>Сумма: {Number(doc.amount).toLocaleString('ru-KZ')} ₸</b></p>}
    {!!doc.lines?.length && <table><thead><tr><th>Наименование</th><th>Сумма</th></tr></thead><tbody>{doc.lines.map(line => <tr key={line.id}><td>{line.name}</td><td>{Number(line.totalAmount ?? line.quantity * (line.unitPrice || 0)).toLocaleString('ru-KZ')} ₸</td></tr>)}</tbody></table>}
    </div></div>
    <footer>{doc.type === 'HR_CHANGE' && <span>Дата: {date(doc.date || doc.createdAt)}</span>}<span>Подготовил(а): {doc.author?.name || '—'}</span>{(signature || doc.type === 'HR_CHANGE') && <span>{signature || 'Подпись: ________________'}</span>}</footer>
    {verification}
  </article>;
}
