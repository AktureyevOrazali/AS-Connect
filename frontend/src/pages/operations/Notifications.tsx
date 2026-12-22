import { PillGlide } from '../../components/PillGlide';
import { contentLayout } from '../../utils/contentLayout';
import { PageToolbar } from '../../components/PageToolbar';
import { DeviceAlertSettings } from '../../components/DeviceAlertSettings';
import { Check as ActionCheckIcon, RefreshCw as ActionRefreshCwIcon } from '../../icons';
import { ActionButton } from '../../components/ActionButton';
import { EmptyState } from '../../components/EmptyState';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { markNotificationsRead } from '../../utils/notifications';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { operationsApi } from '../../api/operations';
import { useAuthStore } from '../../store/auth';
import { formatDate } from '../../utils/format';
import "../../styles/operations.css";
import { QueryState } from './shared';
import { errorText, kinds } from './messages';

export function NotificationsPage() {
  const user = useAuthStore((s) => s.user);
  const cache = useQueryClient();
  const [reading, setReading] = useState(false);
  const [unread, setUnread] = useState(true);
  const [error, setError] = useState("");
  const query = useQuery({
    queryKey: ["notifications", user?.id],
    queryFn: operationsApi.notifications,
    refetchInterval: 60000,
  });
  const items = (query.data || []).filter((i) => !unread || !i.read);
  const read = async (ids: string[]) => {
    if (!user) return;
    setReading(true);
    setError('');
    try {
      await markNotificationsRead(cache, user.id, ids, operationsApi.readNotification);
    } catch (e) {
      setError(errorText(e));
    } finally { setReading(false); }
  };
  return (
    <div className="operations-page" {...contentLayout(items.length, 'cards')}>
      <PageToolbar actions={<><DeviceAlertSettings /><ActionButton icon={<ActionCheckIcon size={18} />} className="btn btn-light" disabled={reading || !query.data?.some(item => !item.read)} onClick={() => void read((query.data || []).filter(item => !item.read).map(item => item.id))}>Прочитать все</ActionButton><ActionButton icon={<ActionRefreshCwIcon size={18} />} className="btn btn-light" onClick={() => void query.refetch()}>
          Обновить
        </ActionButton></>}><PillGlide role="group" aria-label="Фильтр уведомлений"><button className={`btn btn-light${unread ? ' active' : ''}`} aria-pressed={unread} onClick={() => setUnread(true)}>Непрочитанные <span className="workspace-count">{query.data ? query.data.filter(i => !i.read).length : '—'}</span></button>
<button className={`btn btn-light${!unread ? ' active' : ''}`} aria-pressed={!unread} onClick={() => setUnread(false)}>Все</button></PillGlide></PageToolbar>
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      <QueryState
        pending={query.isPending}
        error={query.isError}
        retry={query.refetch}
      />
      {query.data && !query.isError && (items.length ? (
        <div className="action-list">
          {items.map((item) => (
            <article className={`card action-row${item.read ? ' notification-read' : ' notification-new'}`} key={item.id}>
              <span
                className={`status ${item.read ? "status-blue" : "status-yellow"}`}
              >
                {kinds[item.kind]}
              </span>
              <div>
                <Link to={item.href} onClick={() => { if (!item.read) void read([item.id]); }}>
                  <h3>{item.title}</h3>
                </Link>
                <p>{item.detail}</p>
                <small>{formatDate(item.date)}</small>
              </div>
              {!item.read && (
                <ActionButton icon={<ActionCheckIcon size={18} />}
                  className="btn btn-light"
                  disabled={reading}
                  onClick={() => void read([item.id])}
                >
                  Отметить прочитанным
                </ActionButton>
              )}
            </article>
          ))}
        </div>
      ) : <EmptyState title={query.data.length ? 'Непрочитанных уведомлений нет' : 'Уведомлений пока нет'}
        description={query.data.length ? undefined : 'Здесь появятся обновления по вашим задачам и документам.'} />)}
    </div>
  );
}
