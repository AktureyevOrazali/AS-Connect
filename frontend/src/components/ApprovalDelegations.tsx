import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { approvalDelegationsApi, type ApprovalDelegation } from '../api/approvalDelegations';
import { useAuthStore } from '../store/auth';
import { portalDate } from '../utils/analytics';
import { formatDate } from '../utils/format';
import { roleNames } from '../hooks/useSelfProfile';
import { isAxiosError } from 'axios';
import { LoadingSkeleton } from './LoadingSkeleton';

export function ApprovalDelegations() {
  const user = useAuthStore(state => state.user);
  const canManage = ['ADMIN', 'DIRECTOR', 'DEPUTY'].includes(user?.role || '');
  const cache = useQueryClient();
  const [page, setPage] = useState(1);
  const query = useQuery({ queryKey: ['approval-delegations', user?.id, page], queryFn: () => approvalDelegationsApi.list(page), refetchInterval: 30000 });
  const people = useQuery({ queryKey: ['delegation-candidates', user?.id], queryFn: approvalDelegationsApi.candidates });
  const [principalId, setPrincipalId] = useState(user?.id || '');
  const [deputyId, setDeputyId] = useState('');
  const [startDate, setStartDate] = useState(portalDate());
  const [endDate, setEndDate] = useState(portalDate());
  const [reason, setReason] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const refresh = async () => {
    await Promise.all(['approval-delegations', 'document-register', 'attention', 'notifications', 'dashboard'].map(key => cache.invalidateQueries({ queryKey: [key] })));
  };
  const perform = async (action: () => Promise<unknown>, message: string) => {
    setPending(true); setError(''); setMessage('');
    try { await action(); setMessage(message); await refresh(); }
    catch (error) { setError(isAxiosError(error) ? String(error.response?.data?.message || 'Не удалось изменить замещение') : 'Не удалось изменить замещение'); }
    finally { setPending(false); }
  };
  const state = (item: ApprovalDelegation) => item.revokedAt ? 'Отменено' : item.endDate.slice(0, 10) < portalDate() ? 'Завершено' : !item.principal.isActive || !item.deputy.isActive || item.principal.role === 'NONE' || item.deputy.role === 'NONE' ? 'Участник недоступен' : item.startDate.slice(0, 10) > portalDate() ? 'Запланировано' : 'Действует';
  return <section className="card operation-detail delegation-settings" aria-label="Замещение согласующих">
    <h3>Замещение на время отсутствия</h3>
    <details className="ui-inline-help"><summary>Условия замещения</summary><p>Заместитель подписывает и возвращает документы в указанный период (по времени Кызылорды, обе даты включительно). Основной согласующий сохраняет право решения.</p><p>Цепочки замещения, согласование своих документов и подпись двух этапов одним участником не допускаются.</p></details>
    {error && <p className="notice" role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    <form onSubmit={event => { event.preventDefault(); void perform(() => approvalDelegationsApi.create({ principalId, deputyId, startDate, endDate, reason: reason.trim() }), 'Замещение сохранено'); }}>
      <div className="operation-form">
        <label>Основной согласующий
          {canManage ? <select required aria-label="Основной согласующий" value={principalId} onChange={event => { setPrincipalId(event.target.value); setDeputyId(''); }} disabled={pending || people.isPending || people.isError}>
            <option value="">Выберите согласующего</option>{people.data?.map(person => <option key={person.id} value={person.id}>{person.name} · {roleNames[person.role] || person.role}</option>)}
          </select> : <input value={user?.name || ''} readOnly />}
        </label>
        <label>Заместитель<select required aria-label="Заместитель" value={deputyId} onChange={event => setDeputyId(event.target.value)} disabled={pending || people.isPending || people.isError}>
          <option value="">Выберите заместителя</option>{people.data?.filter(person => person.id !== principalId).map(person => <option key={person.id} value={person.id}>{person.name} · {roleNames[person.role] || person.role}</option>)}
        </select></label>
        <label>Начало замещения<input type="date" required value={startDate} onChange={event => setStartDate(event.target.value)} disabled={pending} /></label>
        <label>Окончание (включительно)<input type="date" required min={startDate > portalDate() ? startDate : portalDate()} value={endDate} onChange={event => setEndDate(event.target.value)} disabled={pending} /></label>
        <label>Основание<textarea required minLength={3} maxLength={500} rows={2} placeholder="Например, отпуск или командировка" value={reason} onChange={event => setReason(event.target.value)} disabled={pending} /></label>
      </div>
      {people.isError && <p role="alert">Не удалось загрузить согласующих. <button type="button" className="btn btn-light" onClick={() => void people.refetch()}>Повторить</button></p>}
      <button className="btn btn-primary" type="submit" disabled={pending || people.isPending || people.isError}>{pending ? 'Сохраняем…' : 'Назначить заместителя'}</button>
    </form>
    <h4>Назначения</h4>
    {query.isPending ? <LoadingSkeleton rows={2} /> : query.isError ? <p role="alert">Назначения не загрузились. <button type="button" className="btn btn-light" onClick={() => void query.refetch()}>Повторить</button></p> : query.data?.items.length ? <ul className="delegation-list">{query.data.items.map(item => <li key={item.id}>
      <div><b>{item.principal.name} → {item.deputy.name}</b><p>{formatDate(item.startDate.slice(0, 10))}–{formatDate(item.endDate.slice(0, 10))} · {state(item)}</p><p>{item.reason}</p></div>
      {!item.revokedAt && item.endDate.slice(0, 10) >= portalDate() && (canManage || item.principalId === user?.id) && <button type="button" className="btn btn-light" disabled={pending} onClick={() => void perform(() => approvalDelegationsApi.revoke(item.id), 'Замещение отменено')}>Отменить замещение</button>}
    </li>)}</ul> : <p>Замещения пока не назначены.</p>}
    {query.data && query.data.total > query.data.limit && <nav className="toolbar" aria-label="Страницы замещений"><button type="button" className="btn btn-light" disabled={page === 1 || query.isFetching} onClick={() => setPage(page - 1)}>Назад</button><span>Страница {page} из {Math.ceil(query.data.total / query.data.limit)}</span><button type="button" className="btn btn-light" disabled={page * query.data.limit >= query.data.total || query.isFetching} onClick={() => setPage(page + 1)}>Далее</button></nav>}
  </section>;
}
