import { Link } from 'react-router-dom';
import type { FormDraft } from '../utils/formDrafts';

export function FormDraftBanner({ draft, serverConflict }: { draft: { candidate: FormDraft | null; conflict: boolean; error: string; restoring: boolean; savedAt?: number; restore: () => Promise<void>; discard: () => void; reload: () => void }; serverConflict?: { id: string; message: string } | null }) {
  if (!serverConflict && !draft.conflict && !draft.candidate && !draft.error) {
    return draft.savedAt ? <p className="form-draft-status" role="status" title="Черновик сохранён на этом устройстве">Сохранено · {new Date(draft.savedAt).toLocaleTimeString('ru-RU', { timeZone: 'Asia/Qyzylorda', hour: '2-digit', minute: '2-digit' })}</p> : null;
  }
  return <section className="form-draft-banner" aria-label="Автосохранение черновика" aria-live="polite">
    {serverConflict ? <><p role="alert">{serverConflict.message}</p><Link className="btn btn-light" reloadDocument to={`/service-docs?scope=mine&document=${serverConflict.id}`}>Открыть серверную версию</Link></> : draft.conflict && !draft.candidate ? <><p role="alert">Черновик изменён в другой вкладке. Автосохранение приостановлено.</p><button type="button" className="btn btn-light" onClick={draft.reload}>Загрузить актуальный черновик</button><Link className="btn btn-light" to="/service-docs?scope=mine">Мои документы</Link></> : draft.candidate ? <><p>Найден черновик на этом устройстве от {new Date(draft.candidate.savedAt).toLocaleString('ru-RU', { timeZone: 'Asia/Qyzylorda' })}.</p>{draft.conflict && <p>Загрузка заменит текущий текст формы сохранённой версией.</p>}<div className="actions"><button type="button" className="btn btn-primary" disabled={draft.restoring} onClick={() => void draft.restore()}>{draft.restoring ? 'Восстанавливаем…' : 'Продолжить черновик'}</button>{!draft.conflict && <button type="button" className="btn btn-light" disabled={draft.restoring} onClick={draft.discard}>Начать заново</button>}</div></> : <p role="status">{draft.savedAt ? `Черновик сохранён на этом устройстве · ${new Date(draft.savedAt).toLocaleTimeString('ru-RU', { timeZone: 'Asia/Qyzylorda', hour: '2-digit', minute: '2-digit' })}` : 'Черновик сохраняется автоматически на этом устройстве.'}</p>}
    {draft.error && !serverConflict && <p role="alert">{draft.error}</p>}
  </section>;
}
