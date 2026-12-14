import { useEffect, useRef, useState } from 'react';
import { formDraftKey, readFormDraft, removeFormDraft, writeFormDraft, type FormDraft } from '../utils/formDrafts';

export function useFormDraft<T extends object>(options: { owner: string; scope: string; enabled: boolean; value: T; clientKey: string; serverId?: string; baseVersion?: string; validate: (value: unknown) => value is T; onRestore: (draft: FormDraft<T>) => Promise<void> }) {
  const [candidate, setCandidate] = useState<FormDraft<T> | null>(null);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState('');
  const [restoring, setRestoring] = useState(false);
  const [savedAt, setSavedAt] = useState<number>();
  const [initialized, setInitialized] = useState(false);
  const revision = useRef<string | null>(null);
  const baseline = useRef('');
  const finished = useRef(false);
  const blocked = useRef(false);
  const latest = useRef(options); latest.current = options;
  const serialized = JSON.stringify(options.value);
  const key = formDraftKey(options.owner, options.scope);
  const hasChanges = useRef(false);
  if (initialized && !blocked.current && !finished.current) hasChanges.current = serialized !== baseline.current;
  const reportConflict = () => { blocked.current = true; setConflict(true); };
  const persist = (meta?: { serverId: string; baseVersion: string }, notify = true): 'saved' | 'conflict' | 'unavailable' => {
    const current = latest.current;
    if (finished.current || blocked.current || !initialized) return 'conflict';
    try {
      const record: FormDraft<T> = { schema: 1, owner: current.owner, scope: current.scope, clientKey: current.clientKey, serverId: meta?.serverId || current.serverId, baseVersion: meta?.baseVersion || current.baseVersion, revision: crypto.randomUUID(), savedAt: Date.now(), data: current.value };
      if (!writeFormDraft(localStorage, record, revision.current)) { if (notify) reportConflict(); return 'conflict'; }
      revision.current = record.revision; baseline.current = JSON.stringify(current.value); hasChanges.current = false;
      if (notify) { setSavedAt(record.savedAt); setError(''); }
      return 'saved';
    } catch { if (notify) setError('Автосохранение на устройстве недоступно. Используйте кнопку «Сохранить».'); return 'unavailable'; }
  };
  const persistRef = useRef(persist); persistRef.current = persist;
  useEffect(() => {
    const current = latest.current;
    if (!current.enabled || initialized) return;
    try {
      const record = readFormDraft(localStorage, current.owner, current.scope);
      revision.current = record?.revision || null;
      baseline.current = serialized;
      if (record && current.validate(record.data)) { blocked.current = true; setCandidate(record as FormDraft<T>); }
      setInitialized(true);
    } catch { setError('Автосохранение на устройстве недоступно. Используйте кнопку «Сохранить».'); setInitialized(true); }
  }, [options.enabled, initialized, key, serialized]);
  useEffect(() => {
    if (!options.enabled || !initialized || candidate || conflict || finished.current) return;
    hasChanges.current = serialized !== baseline.current;
    if (!hasChanges.current) return;
    const timer = setTimeout(() => persistRef.current(), 700);
    return () => clearTimeout(timer);
  }, [serialized, initialized, options.enabled, candidate, conflict]);
  useEffect(() => {
    const flush = () => { if (hasChanges.current && !blocked.current) persistRef.current(undefined, false); };
    const visibility = () => { if (document.visibilityState === 'hidden') flush(); };
    const external = (event: StorageEvent) => { if (event.key === key && event.newValue !== event.oldValue && initialized) reportConflict(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('storage', external);
    return () => { flush(); window.removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', visibility); window.removeEventListener('storage', external); };
  }, [key, initialized]);
  const reload = () => {
    const record = readFormDraft(localStorage, options.owner, options.scope);
    if (record && options.validate(record.data)) { setCandidate(record as FormDraft<T>); revision.current = record.revision; setError(''); }
    else setError('Локальный черновик уже сохранён или удалён в другой вкладке. Откройте «Мои документы».');
  };
  const restore = async () => {
    if (!candidate || restoring) return;
    const current = readFormDraft(localStorage, options.owner, options.scope);
    if (current?.revision !== candidate.revision) { reload(); setError('Черновик обновлён в другой вкладке. Проверьте его дату и повторите восстановление.'); return; }
    setRestoring(true); setError('');
    try {
      await latest.current.onRestore(candidate);
      revision.current = candidate.revision; baseline.current = JSON.stringify(candidate.data); hasChanges.current = false;
      setSavedAt(candidate.savedAt); setCandidate(null); setConflict(false); blocked.current = false;
    } catch (error) { setError(error instanceof Error ? error.message : 'Не удалось восстановить черновик.'); }
    finally { setRestoring(false); }
  };
  const discard = () => {
    try {
      if (!removeFormDraft(localStorage, options.owner, options.scope, revision.current)) { reportConflict(); return; }
      revision.current = null; baseline.current = serialized; setCandidate(null); setConflict(false); setError(''); blocked.current = false;
    } catch { setError('Не удалось удалить локальный черновик.'); }
  };
  const clear = () => {
    finished.current = true; hasChanges.current = false;
    try { removeFormDraft(localStorage, options.owner, options.scope, revision.current); } catch { /* Server save already succeeded. */ }
  };
  return { candidate, conflict, error, restoring, savedAt, blocked: !initialized || !!candidate || conflict, restore, discard, reload, checkpoint: (meta: { serverId: string; baseVersion: string }) => persist(meta), clear, pause: reportConflict };
}
