import type { Document, DocumentType } from '../api/documents';

const documentTypeLabels: Record<DocumentType, string> = {
  LETTER: 'Служебное письмо',
  ADVANCE: 'Аванс',
  LEAVE: 'Заявление',
  TRIP: 'Командировка',
  HR_CHANGE: 'Кадровое изменение',
};

// Historic records may carry the default subject of an unrelated letter template.
// Only the display title is repaired; persisted content and signing snapshots stay intact.
const legacyLetterSubjects = new Set(['служебная записка', 'служебное письмо', 'согласование закупки', 'согласование оплаты', 'заявка на ремонт', 'предоставление доступа']);
export function documentTitle(doc: Pick<Document, 'type' | 'subject' | 'data'>): string {
  const subject = doc.subject?.trim() || '';
  const kind = typeof doc.data?.kind === 'string' ? doc.data.kind : '';
  const oldApplicationTitle = (kind === 'отпуск' && subject === 'Заявление на отпуск')
    || (kind === 'увольнение' && subject === 'Заявление на увольнение')
    || (kind === 'без содержания' && subject === 'Без содержания');
  if (doc.type !== 'LETTER' && (!subject || legacyLetterSubjects.has(subject.toLocaleLowerCase('ru')) || (doc.type === 'LEAVE' && oldApplicationTitle))) {
    return resolveDocumentSubject(doc.type, '', kind);
  }
  return subject || documentTypeLabels[doc.type];
}

export function resolveDocumentSubject(
  type: DocumentType,
  subject: string,
  leaveKind = '',
): string {
  const customSubject = subject.trim();
  if (type === 'ADVANCE') return documentTypeLabels.ADVANCE;
  if (type === 'LEAVE') {
    if (leaveKind === 'отпуск') return 'Заявление на ежегодный оплачиваемый трудовой отпуск';
    if (leaveKind === 'без содержания') return 'Заявление на отпуск без сохранения заработной платы';
    if (leaveKind === 'увольнение') return 'Заявление об увольнении по собственному желанию';
    if (leaveKind === 'другое') return customSubject || documentTypeLabels.LEAVE;
    return leaveKind ? leaveKind.charAt(0).toLocaleUpperCase('ru') + leaveKind.slice(1) : documentTypeLabels.LEAVE;
  }
  return customSubject || documentTypeLabels[type];
}
