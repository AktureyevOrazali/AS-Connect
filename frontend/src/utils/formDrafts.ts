import type { CreateDocumentAttachmentDto, CreateDocumentLineDto, DocumentType } from '../api/documents';

export interface FormDraft<T = unknown> {
  schema: 1; owner: string; scope: string; revision: string; savedAt: number;
  clientKey: string; serverId?: string; baseVersion?: string; data: T;
}
export type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export const draftLifetime = 30 * 86400000;
export const formDraftKey = (owner: string, scope: string) => `as-connect:form-draft:v1:${encodeURIComponent(owner)}:${encodeURIComponent(scope)}`;
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
export function readFormDraft(storage: DraftStorage, owner: string, scope: string, now = Date.now()): FormDraft | null {
  try {
    const raw: unknown = JSON.parse(storage.getItem(formDraftKey(owner, scope)) || 'null');
    if (!object(raw) || raw.schema !== 1 || raw.owner !== owner || raw.scope !== scope || typeof raw.revision !== 'string' || typeof raw.clientKey !== 'string' || typeof raw.savedAt !== 'number' || !Number.isFinite(raw.savedAt) || now - raw.savedAt > draftLifetime || !object(raw.data) || (raw.serverId !== undefined && typeof raw.serverId !== 'string') || (raw.baseVersion !== undefined && typeof raw.baseVersion !== 'string')) return null;
    return raw as unknown as FormDraft;
  } catch { return null; }
}
export function writeFormDraft(storage: DraftStorage, draft: FormDraft, expectedRevision: string | null) {
  const current = readFormDraft(storage, draft.owner, draft.scope);
  if ((current?.revision || null) !== expectedRevision) return false;
  storage.setItem(formDraftKey(draft.owner, draft.scope), JSON.stringify(draft));
  return true;
}
export function removeFormDraft(storage: DraftStorage, owner: string, scope: string, expectedRevision: string | null) {
  if ((readFormDraft(storage, owner, scope)?.revision || null) !== expectedRevision) return false;
  storage.removeItem(formDraftKey(owner, scope));
  return true;
}
export interface RequestDraft {
  type: DocumentType; typeChosen: boolean; personId: string; departmentId: string; approverId: string; secondApproverId: string;
  subject: string; comment: string; templateId: string; templateValues: Record<string, string>; amount: string; region: string;
  kind: string; startDate: string; endDate: string; lines: CreateDocumentLineDto[]; attachments: CreateDocumentAttachmentDto[];
}
export function isRequestDraft(value: unknown): value is RequestDraft {
  if (!object(value) || !['LETTER', 'ADVANCE', 'LEAVE', 'TRIP', 'HR_CHANGE'].includes(String(value.type)) || typeof value.typeChosen !== 'boolean' || !object(value.templateValues) || !Object.values(value.templateValues).every(item => typeof item === 'string')) return false;
  if (!['personId', 'departmentId', 'approverId', 'secondApproverId', 'subject', 'comment', 'templateId', 'amount', 'region', 'kind', 'startDate', 'endDate'].every(key => typeof value[key] === 'string')) return false;
  return Array.isArray(value.lines) && value.lines.every(line => object(line) && typeof line.name === 'string' && ['ITEM', 'PERSON'].includes(String(line.lineType)) && (line.personId === undefined || typeof line.personId === 'string') && ['quantity', 'unitPrice', 'totalAmount'].every(key => line[key] === undefined || (typeof line[key] === 'number' && Number.isFinite(line[key])))) && Array.isArray(value.attachments) && value.attachments.every(file => object(file) && ['fileName', 'originalName', 'path'].every(key => typeof file[key] === 'string'));
}
export interface TripDraft { departmentId: string; destination: string; region: string; activePerson: string; purpose: string; startDate: string; endDate: string; comment: string; legacyAmount: number; employees: { personId: string; daily: number; stay: number; transport: number; taxi: number; fuel: number; office: number }[] }
export function isTripDraft(value: unknown): value is TripDraft {
  return object(value) && ['departmentId', 'destination', 'region', 'activePerson', 'purpose', 'startDate', 'endDate', 'comment'].every(key => typeof value[key] === 'string') && typeof value.legacyAmount === 'number' && Number.isFinite(value.legacyAmount) && Array.isArray(value.employees) && value.employees.every(person => object(person) && typeof person.personId === 'string' && ['daily', 'stay', 'transport', 'taxi', 'fuel', 'office'].every(key => typeof person[key] === 'number' && Number.isFinite(person[key])));
}
