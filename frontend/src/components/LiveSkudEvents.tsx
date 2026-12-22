import { SearchExpand } from "./SearchExpand";
import { TableSkeleton } from './LoadingSkeleton';
import { Pause as ActionPauseIcon, Play as ActionPlayIcon } from '../icons';
import { ActionButton } from './ActionButton';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { hikcentralApi } from '../api/hikcentral';
import { trainingMode } from '../config';
import { TableExportButton } from './TableExportButton';
import { useAuthStore } from '../store/auth';

export function LiveSkudEvents() {
  const user = useAuthStore(state => state.user);
  const [paused, setPaused] = useState(false);
  const [search, setSearch] = useState('');
  const scoped = trainingMode || user?.role === 'MANAGER' || user?.role === 'BRANCH_DIRECTOR';
  const query = useQuery({
    queryKey: ['skud-live', user?.id],
    queryFn: async () => {
      if (scoped) return hikcentralApi.getStoredEvents();
      try {
        return await hikcentralApi.getLiveEvents();
      } catch (error) {
        if (!isAxiosError(error) || error.response?.status !== 400) throw error;
        return hikcentralApi.getStoredEvents();
      }
    },
    refetchInterval: paused ? false : 10000,
    retry: false,
  });
  const hasCachedEvents = Boolean(query.data?.events.length);
  const rows = (query.data?.events || []).filter(event => `${event.personName} ${event.device}`.toLocaleLowerCase('ru').includes(search.trim().toLocaleLowerCase('ru')));
  const dateTime = (value: string) => new Date(value).toLocaleString('ru-RU', { timeZone: 'Asia/Qyzylorda' });
  const stored = scoped || query.data?.stored;
  const status = query.isError ? 'Не обновлено' : paused ? 'Пауза' : query.data ? stored ? 'Сохранено' : 'Онлайн' : 'Загрузка…';
  return <section className="live-skud"><div className="live-skud-head"><div><b>{stored ? 'Журнал проходов' : 'Живой журнал СКУД'}</b><p>{query.data?.source || 'Загрузка событий'}</p></div><span role="status" className={`status ${query.isError || paused ? 'status-yellow' : query.data && !stored ? 'status-green' : 'status-blue'}`}>{status}</span><ActionButton icon={paused ? (<ActionPlayIcon size={18} />) : (<ActionPauseIcon size={18} />)} className="btn btn-light" onClick={() => setPaused(value => !value)}>{paused ? 'Продолжить' : 'Пауза'}</ActionButton><TableExportButton disabled={!rows.length} name="Журнал СКУД" sheets={[{ name: 'События', columns: ['Дата и время', 'Сотрудник', 'Считыватель', 'Событие'], rows: rows.map(event => [event.time, event.personName, event.device, event.detail]) }]} /></div><div className="live-skud-toolbar"><SearchExpand aria-label="Поиск события СКУД" placeholder="Сотрудник или считыватель" value={search} onValueChange={setSearch} /><span>{query.data ? `Проверено: ${dateTime(query.data.checkedAt)}` : 'Ожидание данных'}</span></div>
    {query.isError && <div className="live-skud-notice" role="alert"><span>Не удалось обновить журнал. {hasCachedEvents ? 'Показаны последние полученные события.' : 'События пока недоступны.'}</span><button type="button" className="btn btn-light" onClick={() => void query.refetch()}>Повторить</button></div>}
    {(!query.isError || hasCachedEvents) && <div className="live-skud-scroll" role="region" aria-label="События СКУД" tabIndex={0}><table><thead><tr><th>Время</th><th>Сотрудник</th><th>Считыватель</th><th>Событие</th></tr></thead><tbody>{query.isPending ? <TableSkeleton columns={4} label="Загрузка событий СКУД" /> : rows.map(event => <tr key={event.id}><td>{dateTime(event.time)}</td><td>{event.personName}</td><td>{event.device || '—'}</td><td><span className="status status-blue">{stored ? event.detail : 'Проход'}</span></td></tr>)}{!query.isPending && !rows.length && <tr><td colSpan={4}><div className="empty" role="status">{search ? 'Нет событий по запросу' : stored ? 'Сохранённых проходов пока нет' : 'За сегодня событий нет'}</div></td></tr>}</tbody></table></div>}
  </section>;
}
