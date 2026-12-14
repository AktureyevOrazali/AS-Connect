import { documentsApi } from '../api/documents';
import type { FormDraft } from './formDrafts';
import { isAxiosError } from 'axios';

export class DraftVersionConflict extends Error {
  documentId: string;
  constructor(id: string, message: string) { super(message); this.documentId = id; }
}
export async function verifyDraftRecovery(record: FormDraft, owner: string) {
  let saved;
  try { saved = record.serverId ? await documentsApi.getById(record.serverId) : await documentsApi.draftByKey(record.clientKey); }
  catch (error) {
    if (isAxiosError(error) && error.response?.status === 404) throw new Error('Сохранённый документ недоступен. Локальный черновик оставлен на устройстве.');
    throw new Error('Не удалось проверить серверную версию. Повторите восстановление, когда появится связь.');
  }
  if (!saved) return;
  if (saved.authorId !== owner || !['Создано', 'Черновик', 'Отклонено'].includes(saved.status)) throw new DraftVersionConflict(saved.id, 'Документ уже отправлен или больше не доступен для редактирования. Откройте серверную версию.');
  if (!record.serverId || !record.baseVersion || Date.parse(record.baseVersion) !== Date.parse(saved.updatedAt)) throw new DraftVersionConflict(saved.id, 'Серверная версия новее локального черновика. Она не будет перезаписана.');
}
