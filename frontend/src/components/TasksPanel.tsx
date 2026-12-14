import { motion, useReducedMotion } from 'framer-motion';
import { Check as ActionCheckIcon, Play as ActionPlayIcon, RefreshCw as ActionRefreshCwIcon, Save as ActionSaveIcon, X as ActionXIcon } from '../icons';
import { ActionButton } from './ActionButton';
import { Fragment, useEffect, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { globalTasksApi, type TaskStatus } from '../api/globalTasks';
import { useAuthStore } from '../store/auth';
import { DialogShell } from './DialogShell';
import { GlobalTaskModal } from './GlobalTaskModal';
import { formatDate } from '../utils/format';
import { portalDate } from '../utils/analytics';
import { Plus, ArrowLeft, ArrowRight, Calendar, ClipboardList, GripVertical, Layers, Pencil, Search, Settings } from '../icons';
import { TableExportButton } from './TableExportButton';
import { EmptyState } from './EmptyState';
import '../styles/tasks.css';
import { LoadingSkeleton } from './LoadingSkeleton';
import type { GlobalTask } from '../types';
import { personalTaskStatus } from '../utils/personalTasks';
import { taskStages, taskState, useTaskBoard, type TaskColumn } from '../utils/taskBoard';
import { TaskColumnsDialog } from './TaskColumnsDialog';

const MotionLink = motion.create(Link);
type BoardDrag = { id: string; targets: TaskColumn[] };
type PointerDrag = BoardDrag & {
  pointerId: number;
  title: string;
  startX: number;
  startY: number;
  x: number;
  y: number;
  active: boolean;
  scrollRegion: HTMLElement | null;
};
function dropColumnAt(drag: BoardDrag, x: number, y: number) {
  const stage = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-tracker-stage]')?.dataset.trackerStage;
  return drag.targets.find(target => target.id === stage);
}

export function TasksPanel({ compact = false }: { compact?: boolean }) {
  const reduced = useReducedMotion();
  const user = useAuthStore((s) => s.user);
  const manager = ['ADMIN', 'DIRECTOR', 'DEPUTY'].includes(user?.role || '');
  const teamLeader = user?.permissions?.includes('dashboard:area');
  const cache = useQueryClient();
  const [params, setParams] = useSearchParams();
  const companyView = !compact && manager && params.get('scope') === 'company';
  const teamView = !compact && teamLeader && params.get('scope') === 'team';
  const createdView = !compact && manager && params.get('scope') === 'created';
  const board = !compact && params.get('view') === 'board';
  const groupView = companyView || teamView || createdView;
  const scope = teamView ? 'team' : companyView ? 'company' : createdView ? 'created' : 'mine';
  const taskBoard = useTaskBoard(user?.id, scope, board);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const listScope = createdView ? 'company' : scope;
  const groupTab = teamLeader ? { value: 'team', label: 'Задачи команды' } : { value: 'company', label: 'Контроль задач' };
  const id = !compact ? params.get('task') : null;
  const [createOpen, setCreateOpen] = useState(false),
    [filter, setFilter] = useState(''),
    [search, setSearch] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const changing = useRef(false);
  const [editTask, setEditTask] = useState<GlobalTask | null>(null);
  const pointer = useRef<PointerDrag | undefined>(undefined);
  const scrollFrame = useRef(0);
  const [dragged, setDragged] = useState<BoardDrag>();
  const [preview, setPreview] = useState<{ title: string; x: number; y: number }>();
  const [overLane, setOverLane] = useState<string>();
  const [moveError, setMoveError] = useState('');
  useEffect(() => () => cancelAnimationFrame(scrollFrame.current), []);
  const query = useQuery({
    queryKey: ['global-tasks', user?.id, listScope],
    queryFn: teamView ? globalTasksApi.getTeam : listScope === 'company' ? globalTasksApi.getAll : globalTasksApi.getMine,
    refetchInterval: 15000,
  });
  const detail = useQuery({
    queryKey: ['global-task', user?.id, id, ...(teamView ? ['team'] : [])],
    queryFn: () => globalTasksApi.getById(id!, Boolean(teamView)),
    enabled: !!id,
    refetchInterval: 15000,
    retry: false,
  });
  const task = detail.data;
  const myStatus = task ? personalTaskStatus(task, user) : undefined;
  const ownHasSubtasks = task?.assignments?.some(assignment => assignment.personId === user?.personId && assignment.subtasks?.length);
  const workOf = (item: GlobalTask) => (item.assignments ?? [])
    .filter(assignment => groupView || assignment.personId === user?.personId)
    .flatMap(assignment => assignment.subtasks ?? []);
  const statusOf = (item: NonNullable<typeof query.data>[number]) =>
    groupView
      ? item.status
      : personalTaskStatus(item, user)!;
  const columnOf = (item: GlobalTask) => {
    const status = statusOf(item);
    return taskBoard.columns.find(column => column.status === status && column.id === taskBoard.placements[item.id])?.id ||
      taskBoard.columns.find(column => column.id === status)?.id || 'other';
  };
  const scopedRows = (query.data || []).filter(item => createdView
    ? item.creatorId === user?.id && !item.selfAssigned
    : groupView || personalTaskStatus(item, user) !== undefined);
  const today = portalDate();
  const isOverdue = (item: GlobalTask) => Boolean(item.dueDate && item.dueDate.slice(0, 10) < today && statusOf(item) !== 'Выполнено');
  const matchesStatus = (item: GlobalTask, value: string) => !value || (value === 'overdue' ? isOverdue(item) : statusOf(item) === value);
  const searchTerm = search.trim().toLocaleLowerCase('ru');
  const rows = scopedRows
    .filter(item => matchesStatus(item, filter) && (!compact || statusOf(item) !== 'Выполнено') &&
      (!searchTerm || [item.title, item.creator?.name, item.owners, ...(item.assignments?.map(a => a.person.name) || []), ...workOf(item).map(subtask => subtask.title)]
        .some(value => value?.toLocaleLowerCase('ru').includes(searchTerm))))
    .sort(
      (a, b) =>
        Number(statusOf(a) === 'Выполнено') -
          Number(statusOf(b) === 'Выполнено') ||
        (a.dueDate || '9999').localeCompare(b.dueDate || '9999'),
    );
  const refresh = async () => {
    await Promise.all([
      cache.invalidateQueries({ queryKey: ['global-tasks'] }),
      cache.invalidateQueries({ queryKey: ['global-task'] }),
      cache.invalidateQueries({ queryKey: ['notifications'] }),
      cache.invalidateQueries({ queryKey: ['employee-work'] }),
    ]);
  };
  const change = async (taskId: string, status: TaskStatus, column?: TaskColumn) => {
    if (changing.current) return;
    const fromBoard = Boolean(column);
    const teamMove = fromBoard && teamView;
    const aggregateMove = fromBoard && groupView;
    changing.current = true;
    setBusy(true);
    setError('');
    setMoveError('');
    const detailKey = ['global-task', user?.id, taskId, ...(teamView ? ['team'] : [])];
    const listKey = ['global-tasks', user?.id, listScope];
    await Promise.all([cache.cancelQueries({ queryKey: detailKey }), cache.cancelQueries({ queryKey: listKey })]);
    const previousTask = cache.getQueryData<GlobalTask>(detailKey);
    const previousRow = cache.getQueryData<GlobalTask[]>(listKey)?.find(item => item.id === taskId);
    const optimistic = (item: GlobalTask): GlobalTask => ({
      ...item,
      ...(aggregateMove || (item.selfAssigned && item.creatorId === user?.id) ? { status } : {}),
      assignments: item.assignments?.map(assignment => {
        if (!aggregateMove) {
          if (assignment.personId !== user?.personId) return assignment;
          if (status === 'Назначено') return { ...assignment, status, startedAt: null, completedAt: null };
          return status === 'В работе' ? { ...assignment, status, completedAt: null } : { ...assignment, status };
        }
        if (status === 'Назначено') return { ...assignment, status, startedAt: null, completedAt: null };
        if (status === 'Выполнено') return assignment.status === 'Выполнено' ? assignment : { ...assignment, status };
        const previousStatus = item.status === 'Выполнено' ? 'Выполнено' : 'Назначено';
        return assignment.status === previousStatus ? { ...assignment, status, completedAt: null } : assignment;
      }),
    });
    const updateRow = (update: (item: GlobalTask) => GlobalTask) =>
      cache.setQueryData<GlobalTask[]>(listKey, items => items?.map(item => item.id === taskId ? update(item) : item));
    if (fromBoard && previousRow && !matchesStatus(optimistic(previousRow), filter)) setFilter('');
    cache.setQueryData<GlobalTask>(detailKey, item => item ? optimistic(item) : item);
    updateRow(optimistic);
    try {
      const saveStatus = !aggregateMove ? globalTasksApi.setStatus
        : teamMove ? globalTasksApi.setTeamStatus
        : companyView ? globalTasksApi.setCompanyStatus
        : globalTasksApi.setCreatedStatus;
      const updated = await saveStatus(taskId, status, column?.id);
      if (!teamView || teamMove) {
        cache.setQueryData(detailKey, updated);
        updateRow(() => updated);
      }
    } catch (e) {
      cache.setQueryData(detailKey, previousTask);
      if (previousRow) updateRow(() => previousRow);
      const message = isAxiosError<{ message?: string | string[] }>(e) ? e.response?.data?.message : undefined;
      (fromBoard ? setMoveError : setError)((Array.isArray(message) ? message.join(', ') : message) || 'Не удалось изменить статус');
    } finally {
      if (column) await taskBoard.refresh();
      changing.current = false;
      setBusy(false);
      void refresh();
    }
  };
  const moveToColumn = (taskId: string, column: TaskColumn) => {
    void change(taskId, column.status, column);
  };
  const changeSubtask = async (taskId: string, subtaskId: string, status: TaskStatus) => {
    if (changing.current) return;
    changing.current = true;
    setBusy(true);
    setError('');
    try {
      await globalTasksApi.setSubtaskStatus(taskId, subtaskId, status);
      await refresh();
    } catch (e) {
      const message = isAxiosError<{ message?: string }>(e) ? e.response?.data?.message : undefined;
      setError(typeof message === 'string' ? message : 'Не удалось изменить статус подзадачи');
    } finally {
      changing.current = false;
      setBusy(false);
    }
  };
  const openTaskEditor = async (taskId: string) => {
    if (changing.current) return;
    changing.current = true;
    setBusy(true);
    setError('');
    try {
      setEditTask(await globalTasksApi.getById(taskId));
    } catch {
      setError('Не удалось открыть задачу для редактирования');
    } finally {
      changing.current = false;
      setBusy(false);
    }
  };
  const clearDrag = () => { setDragged(undefined); setOverLane(undefined); };
  const startPointerDrag = (event: PointerEvent<HTMLElement>, item: GlobalTask, targets: TaskColumn[]) => {
    if (event.button !== 0 || !event.isPrimary || changing.current) return;
    event.preventDefault();
    const { pointerId, clientX: x, clientY: y, currentTarget } = event;
    currentTarget.setPointerCapture(pointerId);
    pointer.current = { id: item.id, targets, title: item.title, pointerId, startX: x, startY: y, x, y, active: false, scrollRegion: currentTarget.closest('.section-page-content') };
  };
  const scrollWhileDragging = () => {
    const drag = pointer.current;
    if (!drag?.active) return;
    if (drag.scrollRegion) {
      const region = drag.scrollRegion.getBoundingClientRect();
      const edge = 64;
      const speed = drag.y < region.top + edge ? -10 : drag.y > region.bottom - edge ? 10 : 0;
      if (speed) {
        drag.scrollRegion.scrollTop += speed;
        setOverLane(dropColumnAt(drag, drag.x, drag.y)?.id);
      }
    }
    scrollFrame.current = requestAnimationFrame(scrollWhileDragging);
  };
  const movePointerDrag = (event: PointerEvent<HTMLElement>) => {
    const drag = pointer.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (!drag.active) {
      if (Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < 5) return;
      drag.active = true;
      setDragged({ id: drag.id, targets: drag.targets });
      setMoveError('');
      scrollFrame.current = requestAnimationFrame(scrollWhileDragging);
    }
    setPreview({ title: drag.title, x: drag.x, y: drag.y });
    setOverLane(dropColumnAt(drag, drag.x, drag.y)?.id);
  };
  const finishPointerDrag = (event: PointerEvent<HTMLElement>) => {
    const drag = pointer.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    pointer.current = undefined;
    cancelAnimationFrame(scrollFrame.current);
    clearDrag();
    setPreview(undefined);
    const target = drag.active && event.type === 'pointerup' && dropColumnAt(drag, event.clientX, event.clientY);
    if (target) moveToColumn(drag.id, target);
  };
  const close = () => {
    if (!busy) {
      const next = new URLSearchParams(params);
      next.delete('task');
      setParams(next, { replace: true });
      setError('');
    }
  };
  const selectScope = (value: string) => {
    const next = new URLSearchParams(params);
    next.delete('task');
    if (value === 'mine') next.delete('scope');
    else next.set('scope', value);
    setFilter('');
    setMoveError('');
    setParams(next);
  };
  const selectView = (showBoard: boolean) => {
    const next = new URLSearchParams(params);
    if (showBoard) next.set('view', 'board');
    else next.delete('view');
    setMoveError('');
    setParams(next);
  };
  const scopes = [
    { value: 'mine', label: 'Назначено мне' },
    ...(manager ? [{ value: 'created', label: 'Поставленные мной' }] : []),
    ...(manager || teamLeader ? [groupTab] : []),
  ];
  const activeScope = scopes.find(tab => tab.value === scope)?.label;
  const statusFilters = [
    { value: '', label: 'Все задачи', tone: 'all' },
    ...taskStages.map(value => ({ value, label: value, tone: taskState(value) })),
    { value: 'overdue', label: 'Просрочено', tone: 'overdue' },
  ];
  const hasFilters = Boolean(filter || searchTerm);
  const Results = compact ? Fragment : 'div';
  const emptyDescription = createdView
    ? 'Здесь появятся задачи, которые вы поручите коллегам.'
    : groupView ? 'Здесь появятся задачи сотрудников.' : 'Здесь появятся поручения от коллег и задачи, которые вы назначите себе.';

  const renderTask = (item: GlobalTask) => {
    const status = statusOf(item);
    const state = taskState(status);
    const overdue = isOverdue(item);
    const query = compact ? new URLSearchParams() : new URLSearchParams(params);
    query.set('task', item.id);
    const assignees = item.assignments?.map(a => a.person.name) || [];
    const assigneeLabel = assignees.length > 2 ? `${assignees.slice(0, 2).join(', ')} и ещё ${assignees.length - 2}` : assignees.join(', ');
    const origin = item.selfAssigned && item.creatorId === user?.id ? 'Назначил себе' : groupView
      ? assigneeLabel || item.owners || 'Исполнители не указаны'
      : item.creator?.name ? `Постановщик · ${item.creator.name}` : 'Постановщик не указан';
    const deadline = item.dueDate ? formatDate(item.dueDate) : 'Без срока';
    const completed = item.assignments?.filter(a => a.status === 'Выполнено').length || 0;
    const subtasks = workOf(item);
    const completedSubtasks = subtasks.filter(subtask => subtask.status === 'Выполнено').length;
    const percent = subtasks.length ? Math.round(100 * completedSubtasks / subtasks.length) : status === 'Выполнено' ? 100 : 0;
    const icon = state === 'done' ? <ActionCheckIcon size={16} /> : state === 'active' ? <ActionPlayIcon size={12} /> : <span className="task-state-dot" />;

    if (compact) return (
      <MotionLink layout={!reduced} transition={{ type: 'spring', stiffness: 380, damping: 34 }} className={`tasks-row task-state-${state}`} to={`/tasks?${query}`} key={item.id}>
        <span className="task-state-icon" aria-hidden="true">{icon}</span>
        <div className="tasks-row-content">
          <div className="tasks-row-heading"><b>{item.title}</b><span className="status task-status-pill">{status}</span></div>
          <span className="task-row-meta">{origin} · {deadline}{overdue && <em className="tasks-overdue">Просрочено</em>}</span>
          <div className="task-progress">
            <div className="task-progress-label"><small>{state === 'done' ? 'Задача выполнена' : state === 'active' ? 'Выполнение начато' : 'Ожидает начала'}</small><small>{percent}%</small></div>
            <div className="task-progress-track" role="progressbar" aria-label={`Выполнение задачи: ${item.title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{ width: `${percent}%` }} /></div>
          </div>
        </div>
        <ArrowRight className="task-open-icon" size={15} aria-hidden="true" />
      </MotionLink>
    );

    const card = (
      <Link className="tracker-task" data-state={state} to={`/tasks?${query}`} key={item.id} draggable={board ? false : undefined}>
        <span className="tracker-state-icon" aria-hidden="true">{icon}</span>
        <div className="tracker-task-title">
          <strong>{item.title}</strong>
          <span title={assignees.join(', ') || undefined}>{origin}</span>
          {board && item.text && <p>{item.text}</p>}
        </div>
        <div className="tracker-task-meta">
          {subtasks.length > 0 ? <span className="tracker-completion">Подзадачи {completedSubtasks}/{subtasks.length}</span> :
            groupView && assignees.length > 0 && <span className="tracker-completion">{completed} из {assignees.length} готово</span>}
          {item.priority && <span className="tracker-priority" data-high={item.priority === 'Высокий' || undefined}>{item.priority}</span>}
          <span className="tracker-deadline" data-overdue={overdue || undefined}><Calendar size={14} aria-hidden="true" />{overdue ? `Просрочено · ${deadline}` : deadline}</span>
          {!board && <span className="tracker-task-status">{status}</span>}
        </div>
        <ArrowRight className="tracker-task-arrow" size={16} aria-hidden="true" />
      </Link>
    );
    const targets = board ? taskBoard.columns.filter(column => column.id !== columnOf(item)) : [];
    if (!targets.length) return card;

    return (
      <div className="tracker-movable" key={item.id} draggable={!busy} data-dragging={dragged?.id === item.id || undefined}
        onDragStart={event => {
          if (changing.current) { event.preventDefault(); return; }
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/plain', item.id);
          setDragged({ id: item.id, targets });
          setMoveError('');
        }}
        onDragEnd={clearDrag}
      >
        {card}
        <div className="tracker-move-controls">
          <span className="tracker-drag-grip" title="Перетащить карточку" aria-hidden="true"
            onPointerDown={event => startPointerDrag(event, item, targets)} onPointerMove={movePointerDrag}
            onPointerUp={finishPointerDrag} onPointerCancel={finishPointerDrag} onLostPointerCapture={finishPointerDrag}>
            <GripVertical size={18} />
          </span>
          {taskBoard.columns.some(column => column.title !== column.status || column.id !== column.status) ? (
            <select className="tracker-move-select" aria-label={`Переместить «${item.title}»`} value="" disabled={busy} onChange={event => {
              const target = targets.find(column => column.id === event.target.value);
              if (target) moveToColumn(item.id, target);
            }}>
              <option value="" disabled>Переместить…</option>
              {targets.map(target => <option key={target.id} value={target.id}>{target.title}</option>)}
            </select>
          ) : targets.map(target => {
            const backward = target.status === 'Назначено' || status === 'Выполнено';
            const DirectionIcon = backward ? ArrowLeft : ArrowRight;
            const label = target.status === 'Назначено' ? 'Вернуть' : target.status === 'Выполнено' ? 'Завершить' : backward ? 'Возобновить' : 'Начать';
            return <button key={target.id} type="button" className="tracker-move-button" disabled={busy}
              aria-label={`Переместить «${item.title}» в «${target.title}»`} onClick={() => moveToColumn(item.id, target)}>
              {label} <DirectionIcon size={14} aria-hidden="true" />
            </button>;
          })}
        </div>
      </div>
    );
  };
  const panelActions = <div className="actions">
          {!compact && <TableExportButton name="Задачи" disabled={query.isPending || query.isError || !rows.length} sheets={[
            { name: 'Задачи', description: `${activeScope} · ${statusFilters.find(option => option.value === filter)?.label}${searchTerm ? ` · Поиск: ${search.trim()}` : ''}`, columns: ['Задача', 'Статус', 'Приоритет', 'Срок', 'Постановщик', 'Исполнители', 'Описание'], rows: rows.map(t => [t.title, statusOf(t), t.priority, t.dueDate?.slice(0, 10), t.creator?.name, t.assignments?.map(a => a.person.name).join('; ') || t.owners, t.text]) },
            { name: 'Исполнители', columns: ['Задача', 'Исполнитель', 'Статус', 'Начало', 'Завершение'], rows: rows.flatMap(t => (t.assignments || []).map(a => [t.title, a.person.name, a.status, a.startedAt, a.completedAt])) },
          ]} />}
          {compact && (
            <Link className="btn btn-light" to="/tasks">
              Открыть трекер
            </Link>
          )}
          {manager && (
            <button type="button"
              className="btn btn-primary toolbar-text-action"
              aria-label="Новая задача"
              onClick={() => setCreateOpen(true)}
            >
              <Plus size={16} />
              <span>Новая задача</span>
            </button>
          )}
        </div>;
  return (
    <section className={compact ? 'card tasks-panel tasks-panel-compact' : 'tasks-panel tasks-tracker'} aria-label={compact ? undefined : 'Трекер задач'}>
      {compact ? <div className="card-head">
        <h3>Мои задачи</h3>
        {panelActions}
      </div> : <>
        <header className="tracker-header">
          <h2>Трекер задач</h2>
          {panelActions}
        </header>
        <div className="tracker-scope" role="group" aria-label="Область задач">
          {scopes.map(tab => <button type="button" key={tab.value} aria-pressed={scope === tab.value} onClick={() => selectScope(tab.value)}>{tab.label}</button>)}
        </div>
        <div className="tracker-summary" role="group" aria-label="Фильтры по статусу и сроку">
          {statusFilters.map(({ value, label, tone }) => <button type="button" key={value} data-tone={tone} aria-pressed={filter === value} onClick={() => setFilter(value)}>
            <span>{label}</span>
            <strong>{query.isPending || query.isError ? '—' : scopedRows.filter(item => matchesStatus(item, value)).length}</strong>
          </button>)}
        </div>
      </>}
      <Results {...(!compact ? { className: 'tracker-results' } : {})}>
      {!compact && <div className="tracker-tools">
        <label className="tracker-search"><Search size={17} aria-hidden="true" /><input type="search" aria-label="Найти задачу" placeholder="Найти задачу" value={search} onChange={e => setSearch(e.target.value)} /></label>
        <div className="tracker-view" role="group" aria-label="Вид задач">
          <button type="button" aria-pressed={!board} onClick={() => selectView(false)}><ClipboardList size={16} aria-hidden="true" />Список</button>
          <button type="button" data-tour="task-board" aria-pressed={board} onClick={() => selectView(true)}><Layers size={16} aria-hidden="true" />Доска</button>
        </div>
        {board && <button type="button" className="btn btn-light tracker-columns-button" disabled={busy || taskBoard.isPending || taskBoard.isError} onClick={() => setColumnsOpen(true)}><Settings size={16} /> Настроить столбцы</button>}
      </div>}
      {board && !teamView && <p className="tracker-board-hint">Перетаскивайте карточки между столбцами. Статус «Назначено» сбрасывает прогресс{groupView ? ' по всем назначениям' : ' по вашему назначению'}.</p>}
      {board && teamView && <p className="tracker-board-hint">Перетаскивайте карточки в любую колонку. Перенос меняет статус назначений вашей команды.</p>}
      {board && moveError && <p className="tracker-move-error" role="alert">{moveError}</p>}
      {query.isPending || (board && taskBoard.isPending) ? (
        <LoadingSkeleton rows={compact ? 3 : 6} />
      ) : query.isError ? (
        <div className="dashboard-empty" role="alert">
          <b>Задачи не загрузились</b>
          <ActionButton icon={<ActionRefreshCwIcon size={18} />}
            className="btn btn-light"
            onClick={() => void query.refetch()}
          >
            Повторить
          </ActionButton>
        </div>
      ) : board && taskBoard.isError ? (
        <div className="dashboard-empty" role="alert">
          <b>Настройки доски не загрузились</b>
          <button className="btn btn-light" type="button" onClick={() => void taskBoard.refresh()}>Повторить</button>
        </div>
      ) : !rows.length && !board ? (
        compact ? <div className="dashboard-empty" role="status"><b>Нет активных задач</b></div> :
          <EmptyState title={hasFilters ? 'Подходящих задач нет' : 'Задач пока нет'}
            description={hasFilters ? 'Измените запрос или сбросьте фильтры.' : emptyDescription}
            action={hasFilters ? <button className="btn btn-light" type="button" onClick={() => { setFilter(''); setSearch(''); }}>Сбросить фильтры</button> : undefined} />
      ) : compact ? (
        <motion.div layout={!reduced} className="tasks-list bencho-todo-tower">{rows.slice(0, 5).map(renderTask)}</motion.div>
      ) : board ? (
        <div className="tracker-board">
          {[...taskBoard.columns, ...(rows.some(item => columnOf(item) === 'other') ? [{ id: 'other', title: 'Другие', status: '', color: undefined }] : [])]
            .map(column => {
              const items = rows.filter(item => columnOf(item) === column.id);
              const target = dragged?.targets.find(item => item.id === column.id);
              return <section className="tracker-lane" data-tracker-stage={column.id} data-state={taskState(column.status)} data-drop-target={Boolean(target) || undefined} data-drop-over={Boolean(target && overLane === target.id) || undefined} key={column.id} aria-label={column.title}
                style={column.color ? { borderBlockStartColor: column.color, borderBlockStartWidth: 3 } : undefined}
                onDragOver={event => {
                  if (!target) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = 'move';
                  setOverLane(target.id);
                }}
                onDragLeave={event => {
                  if (target && (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget))) {
                    setOverLane(current => current === target.id ? undefined : current);
                  }
                }}
                onDrop={event => {
                  if (!dragged || !target || event.dataTransfer.getData('text/plain') !== dragged.id) return;
                  event.preventDefault();
                  clearDrag();
                  moveToColumn(dragged.id, target);
                }}
              >
                <h3>{column.title} <span>{items.length}</span></h3>
                {items.length ? items.map(renderTask) : <p>Нет задач</p>}
              </section>;
            })}
        </div>
      ) : <div className="tracker-list">{rows.map(renderTask)}</div>}
      </Results>
      {columnsOpen && <TaskColumnsDialog key={scope} columns={taskBoard.columns} revision={taskBoard.revision} onClose={() => setColumnsOpen(false)} onSave={taskBoard.saveColumns} />}
      {preview && createPortal(<div aria-hidden="true" className="tracker-drag-preview" style={{ left: preview.x, top: preview.y }}><GripVertical size={16} />{preview.title}</div>, document.body)}
      <GlobalTaskModal
        defaultSelf={!companyView && !createdView}
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        onSaved={saved => {
          if (!compact && (scope === 'mine' || createdView)) {
            setSearch('');
            selectScope(saved.selfAssigned ? 'mine' : 'created');
          }
          void refresh();
        }}
      />
      {editTask && editTask.id === id && <GlobalTaskModal
        isOpen task={editTask}
        onClose={() => setEditTask(null)}
        onSaved={saved => {
          if (!teamView) cache.setQueryData(['global-task', user?.id, saved.id], saved);
          if (scope === 'mine' && personalTaskStatus(saved, user) === undefined) {
            const next = new URLSearchParams(params);
            next.set('scope', saved.creatorId === user?.id ? 'created' : 'company');
            setFilter('');
            setParams(next, { replace: true });
          }
          void refresh();
        }}
      />}
      <DialogShell
        isOpen={!!id && editTask?.id !== id}
        onClose={close}
        title={task?.title || 'Задача'}
        className="modal tasks-detail"
      >
        <div className="modal-body">
          {detail.isPending ? (
            <p role="status">Загрузка…</p>
          ) : detail.isError ? (
            <p role="alert">Задача не найдена или недоступна.</p>
          ) : (
            task && (
              <>
                <div className="tasks-metadata">
                  <div>
                    <span>Постановщик</span>
                    <b>{task.creator?.name || 'Не указан'}</b>
                  </div>
                  <div>
                    <span>Срок</span>
                    <b>
                      {task.dueDate ? formatDate(task.dueDate) : 'Без срока'}
                    </b>
                  </div>
                  <div>
                    <span>Приоритет</span>
                    <b>{task.priority}</b>
                  </div>
                  <div>
                    <span>Статус</span>
                    <b>{groupView ? task.status : myStatus || task.status}</b>
                  </div>
                </div>
                <p className="tasks-description">{task.text}</p>
                <h4>Исполнители</h4>
                <ul className="tasks-assignees">
                  {task.assignments?.map(assignment => {
                    const canChange = assignment.personId === user?.personId || (manager && task.creatorId === user?.id);
                    return <li key={assignment.id}>
                      <div className="tasks-assignee-summary"><span>{assignment.person.name}</span><b>{assignment.status}</b>
                        {assignment.completedAt && <small>{formatDate(assignment.completedAt)}</small>}
                      </div>
                      {!!assignment.subtasks?.length && <ul className="tasks-subtasks" aria-label={`Подзадачи: ${assignment.person.name}`}>
                        {assignment.subtasks.map(subtask => <li key={subtask.id}>
                          <span>{subtask.title}</span>
                          {canChange ? <select value={subtask.status} disabled={busy} aria-label={`Статус подзадачи «${subtask.title}»`}
                            onChange={event => void changeSubtask(task.id, subtask.id, taskStages[event.target.selectedIndex])}>
                            {taskStages.map(status => <option key={status}>{status}</option>)}
                          </select> : <small>{subtask.status}</small>}
                        </li>)}
                      </ul>}
                    </li>;
                  })}
                </ul>
                {!task.assignments?.length && (
                  <p>{task.selfAssigned ? task.creator?.name || 'Вы' : task.owners || 'Не назначены'}</p>
                )}
              </>
            )
          )}
          {error && (
            <p role="alert" className="rejection-reason">
              {Array.isArray(error) ? error.join(', ') : error}
            </p>
          )}
        </div>
        <div className="modal-foot">
          <ActionButton icon={<ActionXIcon size={18} />} className="btn btn-light" disabled={busy} onClick={close}>
            Закрыть
          </ActionButton>
          {manager && task && <ActionButton icon={<Pencil size={16} />} className="btn btn-light" disabled={busy} onClick={() => void openTaskEditor(task.id)}>
            Редактировать
          </ActionButton>}
          {id && myStatus === 'Назначено' && (
            <ActionButton icon={busy ? (<ActionSaveIcon size={18} />) : (<ActionPlayIcon size={18} />)}
              className="btn btn-primary"
              disabled={busy}
              onClick={() => void change(id, 'В работе')}
            >
              {busy ? 'Сохраняем…' : 'Начать'}
            </ActionButton>
          )}
          {id && myStatus === 'В работе' && (
            <ActionButton icon={busy ? (<ActionSaveIcon size={18} />) : (<ActionCheckIcon size={18} />)}
              className="btn btn-primary"
              disabled={busy}
              onClick={() => void change(id, 'Выполнено')}
            >
              {busy ? 'Сохраняем…' : ownHasSubtasks ? 'Завершить все мои подзадачи' : 'Завершить'}
            </ActionButton>
          )}
        </div>
      </DialogShell>
    </section>
  );
}
