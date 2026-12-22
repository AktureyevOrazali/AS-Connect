import { PillGlide } from '../../components/PillGlide';
import { SearchExpand } from "../../components/SearchExpand";
import { contentLayout } from '../../utils/contentLayout';
import { PageToolbar } from '../../components/PageToolbar';
import { ArrowLeft as ActionArrowLeftIcon, ArrowRight as ActionArrowRightIcon, RefreshCw as ActionRefreshCwIcon } from '../../icons';
import { ActionButton } from '../../components/ActionButton';
import { EmptyState } from '../../components/EmptyState';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { operationsApi } from '../../api/operations';
import { useAuthStore } from '../../store/auth';
import { TableExportButton } from '../../components/TableExportButton';
import { formatDate } from '../../utils/format';
import { LoadingSkeleton } from '../../components/LoadingSkeleton';
import "../../styles/operations.css";
import { QueryState } from './shared';
import { kinds } from './messages';

export function AttentionPage() {
  const user = useAuthStore((s) => s.user);
  const [kind, setKind] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [deadline, setDeadline] = useState('');
  const query = useQuery({
    queryKey: ["attention", user?.id],
    queryFn: operationsApi.attention,
    refetchInterval: 15000,
  });
  const allItems = query.data?.items || [];
  const deadlineMatches = (item: typeof allItems[number], value: string) => value === 'overdue' ? item.overdue : value === 'today' ? item.dueToday : value === 'upcoming' ? item.dueAt && !item.overdue && !item.dueToday : value === 'none' ? !item.dueAt : true;
  const items = allItems.filter(
    (item) =>
      (!kind || item.kind === kind) &&
      deadlineMatches(item, deadline) &&
      `${item.title} ${item.detail}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const pageCount = Math.max(1, Math.ceil(items.length / 30));
  const currentPage = Math.min(page, pageCount);
  const pageItems = items.slice((currentPage - 1) * 30, currentPage * 30);
  const hasFilters = !!(kind || search || deadline);
  const resetFilters = () => { setKind(''); setSearch(''); setDeadline(''); setPage(1); };
  return (
    <div className="operations-page" {...contentLayout(pageItems.length, 'cards')}>
      {allItems.length > 0 && <><PageToolbar actions={<div className="actions">
          <TableExportButton
            name="Требует моего действия"
            disabled={query.isError || !items.length}
            sheets={[
              {
                name: "Очередь",
                columns: ["Раздел", "Объект", "Что сделать", "Подробности", "Срок", "Просрочено"],
                rows: items.map((i) => [
                  kinds[i.kind],
                  i.title,
                  i.actionLabel || i.title,
                  i.detail,
                  i.dueAt,
                  i.overdue ? 'Да' : 'Нет',
                ]),
              },
            ]}
          />
          <ActionButton icon={<ActionRefreshCwIcon size={18} />}
            className="btn btn-light"
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
          >
            Обновить
          </ActionButton>
        </div>}><PillGlide className="attention-deadlines" role="group" aria-label="Сроки действий">
        {[['', 'Все'], ['overdue', 'Просрочено'], ['today', 'Сегодня'], ['upcoming', 'Позже'], ['none', 'Без срока']].map(([value, label]) => <button key={value} type="button" className={`btn btn-light${deadline === value ? ' active' : ''}`} aria-pressed={deadline === value} onClick={() => { setDeadline(value); setPage(1); }}>
          {label} <span className="workspace-count">{query.data ? allItems.filter(item => deadlineMatches(item, value)).length : '—'}</span>
        </button>)}
      </PillGlide></PageToolbar>
      <div className="card toolbar">
        <SearchExpand
          aria-label="Поиск действия"
          placeholder="Поиск по очереди"
          value={search}
          onValueChange={nextValue => { setSearch(nextValue); setPage(1); }}
        />
        <select
          aria-label="Раздел очереди"
          value={kind}
          onChange={(e) => { setKind(e.target.value); setPage(1); }}
        >
          <option value="">Все действия</option>
          {Object.entries(kinds)
            .filter(([k]) => k !== "signed")
            .map(([key, label]) => (
              <option key={key} value={key}>
                {label} · {(query.data?.items || []).filter(item => item.kind === key).length}
              </option>
            ))}
        </select>
        <span className="workspace-result-count" role="status">{query.isPending ? 'Загрузка…' : query.isError ? 'Нет данных' : `Действий: ${items.length}`}</span>
        {hasFilters && <button type="button" className="btn btn-light" onClick={resetFilters}>Сбросить фильтры</button>}
      </div></>}
      {items.length > 30 && <nav className="workspace-pagination" aria-label="Страницы очереди">
        <span>{(currentPage - 1) * 30 + 1}–{Math.min(currentPage * 30, items.length)} из {items.length}</span>
        <ActionButton icon={<ActionArrowLeftIcon size={18} />} className="btn btn-light" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} aria-label="Предыдущая страница" />
        <ActionButton icon={<ActionArrowRightIcon size={18} />} className="btn btn-light" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)} aria-label="Следующая страница" />
      </nav>}
      <div className="attention-results" tabIndex={0} role="region" aria-label="Очередь действий">
      {query.isPending && <LoadingSkeleton />}
      <QueryState
        pending={false}
        error={query.isError}
        retry={query.refetch}
      />
      {query.data && !query.isError && (items.length ? (
        <div className="action-list">
          {pageItems.map((item) => (
            <Link className="card action-row attention-action" key={item.id} to={item.href}>
              <span className="status status-blue">{kinds[item.kind]}</span>
              <div>
                <h3>{item.date && item.title.endsWith(` · ${item.date}`) ? item.title.slice(0, -(item.date.length + 3)) : item.title}</h3>
                <p>{item.detail}</p>
                <small className={item.overdue ? 'operation-overdue' : undefined}>
                  {item.dueAt ? `${item.overdue ? 'Просрочено · ' : item.dueToday ? 'Сегодня · ' : ''}Срок: ${item.dueKind === 'instant' ? new Date(item.dueAt).toLocaleString('ru-RU', { timeZone: 'Asia/Qyzylorda', dateStyle: 'short', timeStyle: 'short' }) : formatDate(item.dueAt.slice(0, 10))}` : 'Срок не установлен'}
                </small>
              </div>
              <span className="attention-action-label">{item.actionLabel || 'Открыть'} <ActionArrowRightIcon size={15} aria-hidden="true" /></span>
            </Link>
          ))}
        </div>
      ) : <EmptyState
        title={allItems.length ? 'По выбранным фильтрам действий нет' : 'Сейчас от вас не требуется действий'}
        description={allItems.length ? undefined : 'Здесь появятся документы на подпись, возвраты, задачи и другие действия, которые ждут вас.'}
      />)}
      </div>
      {query.data && <small className="attention-updated">Обновлено: {new Date(query.data.checkedAt).toLocaleTimeString('ru-RU', { timeZone: 'Asia/Qyzylorda', hour: '2-digit', minute: '2-digit' })}</small>}
    </div>
  );
}
