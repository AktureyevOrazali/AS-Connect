import { Pause as ActionPauseIcon, Play as ActionPlayIcon } from '../icons';
import { ActionButton } from './ActionButton';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { hikcentralApi } from '../api/hikcentral';
import { TableExportButton } from './TableExportButton';
import { useAuthStore } from '../store/auth';

export function LiveSkudEvents() {
  const userId = useAuthStore(state => state.user?.id);
  const [paused, setPaused] = useState(false);
  const [search, setSearch] = useState('');
  const query = useQuery({ queryKey: ['skud-live', userId], queryFn: hikcentralApi.getLiveEvents, refetchInterval: paused ? false : 10000, retry: false });
  const hasCachedEvents = Boolean(query.data?.events.length);
  const rows = (query.data?.events || []).filter(event => `${event.personName} ${event.device}`.toLocaleLowerCase('ru').includes(search.trim().toLocaleLowerCase('ru')));
  const dateTime = (value: string) => new Date(value).toLocaleString('ru-RU', { timeZone: 'Asia/Qyzylorda' });
  return <section className="live-skud"><div className="live-skud-head"><div><b>Живой журнал СКУД</b><p>{query.data?.source || 'Подключение к источнику'} · обновление каждые 10 секунд</p></div><span className={`status ${query.isError || paused ? 'status-yellow' : query.data ? 'status-green' : 'status-blue'}`}>{query.isError ? 'Связь потеряна' : paused ? 'Пауза' : query.data ? 'Онлайн' : 'Подключение…'}</span><ActionButton icon={paused ? (<ActionPlayIcon size={18} />) : (<ActionPauseIcon size={18} />)} className="btn btn-light" onClick={() => setPaused(value => !value)}>{paused ? 'Продолжить' : 'Пауза'}</ActionButton><TableExportButton disabled={!rows.length} name="Журнал СКУД" sheets={[{ name: 'События', columns: ['Дата и время', 'Сотрудник', 'Считыватель', 'Событие', 'Подробности'], rows: rows.map(event => [event.time, event.personName, event.device, 'Проход', event.detail]) }]} /></div><div className="live-skud-toolbar"><input type="search" aria-label="Поиск события СКУД" placeholder="Сотрудник или считыватель" value={search} onChange={event => setSearch(event.target.value)} /><span>{query.data ? `Проверено: ${dateTime(query.data.checkedAt)}` : 'Ожидание данных'}</span></div>
    {query.isError && <div className="live-skud-notice" role="alert"><span>Не удалось обновить журнал. {hasCachedEvents ? 'Показаны последние полученные события.' : 'События пока недоступны.'}</span><button type="button" className="btn btn-light" onClick={() => void query.refetch()}>Повторить</button></div>}
    {(!query.isError || hasCachedEvents) && <div className="live-skud-scroll" role="region" aria-label="События СКУД" tabIndex={0}><table><thead><tr><th>Время</th><th>Сотрудник</th><th>Считыватель</th><th>Событие</th></tr></thead><tbody>{rows.map(event => <tr key={event.id}><td>{dateTime(event.time)}</td><td>{event.personName}</td><td>{event.device || '—'}</td><td><span className="status status-blue">Проход</span></td></tr>)}{!rows.length && <tr><td colSpan={4}><div className="empty" role="status">{query.isPending ? 'Подключаемся к СКУД…' : search ? 'Нет событий по запросу' : 'За сегодня событий нет'}</div></td></tr>}</tbody></table></div>}
  </section>;
}
