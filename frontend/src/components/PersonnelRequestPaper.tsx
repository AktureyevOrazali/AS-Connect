import type { CSSProperties, ReactNode } from 'react';
import { personnelRequestLayout } from '../utils/hrDocuments';
import './DocumentPaper.css';
import './PersonnelRequestPaper.css';

export function PersonnelRequestPaper({ kind = '', organization, recipient, employee, text, date, signature, verification }: {
  kind?: string;
  organization?: string;
  recipient?: string;
  employee?: string;
  text?: string;
  date?: string;
  signature?: string;
  verification?: ReactNode;
}) {
  const layout = personnelRequestLayout(kind, organization);
  const spacing = {
    '--request-top': layout.top / 14,
    '--request-title-gap': layout.titleGap / 14,
    '--request-signature-gap': layout.signatureGap / 14,
  } as CSSProperties;

  return <article className="document-paper personnel-request-paper" aria-label="Печатный вид заявления">
    <div className="personnel-request-form" style={spacing}>
      <div className="personnel-request-addressee">
        <div>Директору</div>
        <div>{layout.organization || '________________'}</div>
        <div>{recipient || '________________'}</div>
        <div>От {employee || '________________'}</div>
      </div>
      <h3>ЗАЯВЛЕНИЕ</h3>
      <div>{(text || 'Текст заявления появится по мере заполнения.').split(/\n\n/).map((paragraph, index) =>
        <p className="personnel-request-paragraph" key={index}>{paragraph}</p>)}</div>
      <div className="personnel-request-signature">
        <div>{date || (layout.labeledSignature ? 'Дата' : '________________')}</div>
        <div>{signature || (layout.labeledSignature ? 'Подпись' : '________________')}</div>
      </div>
    </div>
    {verification}
  </article>;
}
