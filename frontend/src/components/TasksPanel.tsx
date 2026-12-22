import { PillGlide } from './PillGlide';
import { SearchExpand } from "./SearchExpand";
import { LayoutGroup, motion, useMotionValue, useReducedMotion } from 'framer-motion';
import { Check as ActionCheckIcon, Circle, CircleCheck, Clock, ListTodo, RefreshCw as ActionRefreshCwIcon, Save as ActionSaveIcon } from '../icons';
import { ActionButton } from './ActionButton';
import { Fragment, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { globalTasksApi, type TaskStatus, type UpdateGlobalTaskDto } from '../api/globalTasks';
import { useAuthStore } from '../store/auth';
import { DialogShell } from './DialogShell';
import { GlobalTaskModal } from './GlobalTaskModal';
import { TaskAttachmentList } from './TaskAttachments';
import { TaskSubtaskActions, TaskSubtaskAdd } from './TaskSubtaskControls';
import { TaskSubtaskList } from './TaskSubtaskList';
import { formatDate } from '../utils/format';
import { portalDate } from '../utils/analytics';
import { Plus, ArrowLeft, ArrowRight, Calendar, ChevronRight, ClipboardList, FileText, GripVertical, Layers, ListChecks, Pencil, Settings, Tags, User } from '../icons';
import { TableExportButton } from './TableExportButton';
import { EmptyState } from './EmptyState';
import '../styles/tasks.css';
import { LoadingSkeleton } from './LoadingSkeleton';
import type { GlobalTask, TaskSubtask } from '../types';
import { personalTaskStatus, withSubtaskStatus } from '../utils/personalTasks';
import { taskStages, taskState, useTaskBoard, type TaskColumn } from '../utils/taskBoard';
import { TaskColumnsDialog } from './TaskColumnsDialog';

const MotionLink = motion.create(Link);
const taskPriorities = ['Высокий', 'Средний', 'Низкий'];
const taskTitleCollator = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });
type TaskSort = 'deadline' | 'priority' | 'title';

function subtaskProgress(subtasks: TaskSubtask[]) {
  const total = subtasks.length;
  const completed = subtasks.filter(subtask => subtask.status === 'Выполнено').length;
  return { total, completed, percent: total ? Math.round(100 * completed / total) : 0 };
}

function priorityRank(priority: string) {
  const index = taskPriorities.indexOf(priority);
  return index === -1 ? taskPriorities.length : index;
}

type BoardDrag = { id: string; targets: TaskColumn[] };
type PointerDrag = BoardDrag & {
  pointerId: number;
  handle: HTMLElement;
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

export function TasksPanel({ compact = false, taskId, onCloseTask }: { compact?: boolean; taskId?: string; onCloseTask?: () => void }) {
  const reduced = useReducedMotion();
  const user = useAuthStore((s) => s.user);
  const manager = ['ADMIN', 'DIRECTOR', 'DEPUTY'].includes(user?.role || '');
  const teamLeader = Boolean(user?.permissions?.includes('dashboard:area'));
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
  const [sort, setSort] = useState<TaskSort>('deadline');
  const listScope = createdView ? 'company' : scope;
  const groupTab = teamLeader ? { value: 'team', label: 'Задачи команды' } : { value: 'company', label: 'Контроль задач' };
  const id = compact ? taskId : params.get('task');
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
  const [preview, setPreview] = useState<string>();
  const previewX = useMotionValue(0);
  const previewY = useMotionValue(0);
  const [overLane, setOverLane] = useState<string>();
  const [moveError, setMoveError] = useState('');
  const [moveMessage, setMoveMessage] = useState('');
  const [pendingPlacement, setPendingPlacement] = useState<{ scope: string; taskId: string; columnId: string }>();
  useEffect(() => () => cancelAnimationFrame(scrollFrame.current), []);
  useEffect(() => {
    if (preview === undefined) return;
    const cancel = (event: KeyboardEvent) => {
      const drag = pointer.current;
      if (event.key !== 'Escape' || !drag) return;
      pointer.current = undefined;
      cancelAnimationFrame(scrollFrame.current);
      if (drag.handle.hasPointerCapture(drag.pointerId)) drag.handle.releasePointerCapture(drag.pointerId);
      setDragged(undefined);
      setOverLane(undefined);
      setPreview(undefined);
    };
    document.addEventListener('keydown', cancel);
    return () => document.removeEventListener('keydown', cancel);
  }, [preview]);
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
  const canAddSelfSubtask = manager && task?.selfAssigned && task.creatorId === user?.id;
  const myStatus = task ? personalTaskStatus(task, user) : undefined;
  const ownHasSubtasks = task?.selfAssigned ? task.creatorId === user?.id && Boolean(task.selfSubtasks?.length)
    : task?.assignments?.some(assignment => assignment.personId === user?.personId && assignment.subtasks?.length);
  const workOf = (item: GlobalTask) => item.selfAssigned ? item.selfSubtasks ?? [] : (item.assignments ?? [])
    .filter(assignment => groupView || assignment.personId === user?.personId)
    .flatMap(assignment => assignment.subtasks ?? []);
  const statusOf = (item: NonNullable<typeof query.data>[number]) =>
    groupView
      ? item.status
      : personalTaskStatus(item, user)!;
  const detailStatus = task ? statusOf(task) || task.status : '';
  const detailProgress = subtaskProgress(task ? workOf(task) : []);
  const columnOf = (item: GlobalTask) => {
    const status = statusOf(item);
    const placement = pendingPlacement?.scope === scope && pendingPlacement.taskId === item.id
      ? pendingPlacement.columnId : taskBoard.placements[item.id];
    return taskBoard.columns.find(column => column.status === status && column.id === placement)?.id ||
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
    .filter(item => matchesStatus(item, filter) &&
      (!searchTerm || [item.title, item.creator?.name, item.owners, ...(item.assignments?.map(a => a.person.name) || []), ...workOf(item).map(subtask => subtask.title)]
        .some(value => value?.toLocaleLowerCase('ru').includes(searchTerm))))
    .sort((a, b) => {
      if (!compact && !board) {
        if (sort === 'title') return taskTitleCollator.compare(a.title, b.title);
        if (sort === 'priority') {
          const difference = priorityRank(a.priority) - priorityRank(b.priority);
          if (difference) return difference;
        }
      }
      return Number(statusOf(a) === 'Выполнено') - Number(statusOf(b) === 'Выполнено') ||
        (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
    });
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
    setMoveMessage('');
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
    if (column) setPendingPlacement({ scope, taskId, columnId: column.id });
    const applyStatus = (item: GlobalTask) => statusOf(item) === status ? item : optimistic(item);
    cache.setQueryData<GlobalTask>(detailKey, item => item ? applyStatus(item) : item);
    updateRow(applyStatus);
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
      if (column) setMoveMessage(`«${updated.title}» → «${column.title}»`);
    } catch (e) {
      if (column) setPendingPlacement(undefined);
      cache.setQueryData(detailKey, previousTask);
      if (previousRow) updateRow(() => previousRow);
      const message = isAxiosError<{ message?: string | string[] }>(e) ? e.response?.data?.message : undefined;
      (fromBoard ? setMoveError : setError)((Array.isArray(message) ? message.join(', ') : message) || 'Не удалось изменить статус');
    } finally {
      if (column) {
        await taskBoard.refresh();
        setPendingPlacement(undefined);
      }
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
    const details = { queryKey: ['global-task', user?.id, taskId] };
    const lists = { queryKey: ['global-tasks', user?.id] };
    await Promise.all([cache.cancelQueries(details), cache.cancelQueries(lists)]);
    const previousDetails = cache.getQueriesData<GlobalTask>(details);
    const previousRows = cache.getQueriesData<GlobalTask[]>(lists).map(([key, items]) => [key, items?.find(item => item.id === taskId)] as const);
    const update = (item: GlobalTask) => withSubtaskStatus(item, subtaskId, status);
    cache.setQueriesData<GlobalTask>(details, item => item && update(item));
    cache.setQueriesData<GlobalTask[]>(lists, items => items?.map(item => item.id === taskId ? update(item) : item));
    try {
      await globalTasksApi.setSubtaskStatus(taskId, subtaskId, status);
    } catch (e) {
      for (const [key, item] of previousDetails) cache.setQueryData(key, item);
      for (const [key, item] of previousRows) {
        if (item) cache.setQueryData<GlobalTask[]>(key, items => items?.map(row => row.id === taskId ? item : row));
      }
      const message = isAxiosError<{ message?: string }>(e) ? e.response?.data?.message : undefined;
      setError(typeof message === 'string' ? message : 'Не удалось изменить статус подзадачи');
    } finally {
      await refresh();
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
  const saveSubtask = async (item: GlobalTask, changes: Pick<UpdateGlobalTaskDto, 'selfSubtasks' | 'subtasks' | 'removeSubtaskId' | 'subtaskOrder'>) => {
    if (changing.current) return false;
    changing.current = true;
    setBusy(true);
    setError('');
    try {
      const saved = await globalTasksApi.update(item.id, {
        expectedUpdatedAt: item.updatedAt,
        ...changes,
      });
      if (!teamView) cache.setQueryData(['global-task', user?.id, item.id], saved);
      await refresh();
      return true;
    } catch (e) {
      if (isAxiosError(e) && e.response?.status === 409) await refresh();
      throw e;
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
    pointer.current = { id: item.id, targets, title: item.title, pointerId, handle: currentTarget, startX: x, startY: y, x, y, active: false, scrollRegion: currentTarget.closest('.section-page-content') };
  };
  const scrollWhileDragging = () => {
    const drag = pointer.current;
    if (!drag?.active) return;
    if (drag.scrollRegion) {
      const region = drag.scrollRegion.getBoundingClientRect();
      const edge = 64;
      const speed = drag.y < region.top + edge ? -Math.min(16, (region.top + edge - drag.y) / 4)
        : drag.y > region.bottom - edge ? Math.min(16, (drag.y - region.bottom + edge) / 4) : 0;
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
      setPreview(drag.title);
      setMoveError('');
      scrollFrame.current = requestAnimationFrame(scrollWhileDragging);
    }
    previewX.set(drag.x);
    previewY.set(drag.y);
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
      if (compact) onCloseTask?.();
      else {
        const next = new URLSearchParams(params);
        next.delete('task');
        setParams(next, { replace: true });
      }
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
    { value: 'mine', label: 'Назначенные мне' },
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
  const renderSubtasks = (item: GlobalTask, subtasks: TaskSubtask[], canChange: boolean, label: string, personId?: string) => {
    const canManageSubtasks = manager && (!item.selfAssigned || item.creatorId === user?.id);
    return <TaskSubtaskList key={personId ?? item.id} subtasks={subtasks} label={label} busy={busy}
      onSave={canManageSubtasks ? subtaskIds => saveSubtask(item, { subtaskOrder: { personId, subtaskIds } }) : undefined}
      renderRow={subtask => {
        const state = taskState(subtask.status);
        const completed = state === 'done';
        const Icon = completed ? CircleCheck : canChange ? Circle : state === 'active' ? Clock : ListTodo;
        return <>
          {canChange ? <button type="button" className="task-subtask-toggle" aria-label={`Выполнение подзадачи «${subtask.title}»`}
            aria-pressed={completed} aria-disabled={busy || undefined} title={completed ? 'Вернуть подзадачу в назначенные' : 'Отметить подзадачу выполненной'}
            onClick={() => void changeSubtask(item.id, subtask.id, completed ? 'Назначено' : 'Выполнено')}>
            <span className="task-subtask-icon"><Icon size={17} aria-hidden="true" /></span>
          </button> : <span className="task-subtask-icon"><Icon size={17} aria-hidden="true" /></span>}
          <span className="task-subtask-title">{subtask.title}</span>
          {canChange ? <select value={subtask.status} disabled={busy} aria-label={`Статус подзадачи «${subtask.title}»`}
            onChange={event => void changeSubtask(item.id, subtask.id, taskStages[event.target.selectedIndex])}>
            {taskStages.map(status => <option key={status}>{status}</option>)}
          </select> : <small>{subtask.status}</small>}
          {canManageSubtasks && <TaskSubtaskActions busy={busy} title={subtask.title}
            onRename={title => saveSubtask(item, personId ? { subtasks: [{ id: subtask.id, title, personId }] } : { selfSubtasks: [{ id: subtask.id, title }] })}
            onRemove={() => saveSubtask(item, { removeSubtaskId: subtask.id })} />}
        </>;
      }} />;
  };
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
    const progress = subtaskProgress(subtasks);
    const StatusIcon = state === 'done' ? CircleCheck : state === 'active' ? Clock : ListTodo;

    if (compact) {
      const percent = progress.total ? progress.percent : state === 'done' ? 100 : 0;
      const progressLabel = progress.total ? `Подзадачи: ${progress.completed} из ${progress.total}`
        : state === 'done' ? 'Задача выполнена' : state === 'active' ? 'Выполнение начато' : 'Ожидает начала';
      return (
        <MotionLink layout={!reduced && 'position'} transition={{ type: 'spring', stiffness: 380, damping: 34 }} className={`tasks-row task-state-${state}`} to={`/tasks?${query}`} key={item.id}>
          <span className="task-state-icon" aria-hidden="true"><StatusIcon size={17} /></span>
          <div className="tasks-row-content">
            <div className="tasks-row-heading"><b title={item.title}>{item.title}</b><span className="status task-status-pill">{status}</span></div>
            <span className="task-row-meta" title={origin}>{origin} · {deadline}{overdue && <em>Просрочено</em>}</span>
            <div className="task-progress-label"><small>{progressLabel}</small><small>{percent}%</small></div>
            <div className="task-progress-track" role="progressbar" aria-label={`Выполнение задачи: ${item.title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
              <span className="motion-progress" style={{ transform: `scaleX(${percent / 100})` }} />
            </div>
          </div>
        </MotionLink>
      );
    }

    if (!board) {
      const people = groupView ? assigneeLabel || item.owners
        : item.selfAssigned && item.creatorId === user?.id ? undefined : item.creator?.name;
      const priority = item.priority === 'Высокий' || item.priority === 'Критичный' ? item.priority : undefined;
      const progressLabel = progress.total > 0 ? 'Подзадачи' : groupView && assignees.length > 0 ? 'Выполнили' : '';
      const progressCount = progress.total > 0 ? `${progress.completed}/${progress.total}` : `${completed}/${assignees.length}`;

      return <MotionLink className="tracker-task" data-state={state} to={`/tasks?${query}`} key={item.id}
        layout={!reduced && 'position'} transition={{ layout: { type: 'spring', stiffness: 420, damping: 36 } }}>
        <div className="tracker-list-main">
          <strong>{item.title}</strong>
          {(people || progressLabel || item.dueDate || priority) && <div className="tracker-list-meta">
            {people && <span title={assignees.join(', ') || people}>
              <span className="sr-only">{groupView ? 'Исполнители: ' : 'Постановщик: '}</span>{people}
            </span>}
            {progressLabel && <span className="tracker-list-checklist" title={progressLabel}>
              <ListChecks size={14} aria-hidden="true" /><span className="sr-only">{progressLabel}: </span>{progressCount}
            </span>}
            {item.dueDate && <time dateTime={item.dueDate.slice(0, 10)} data-overdue={overdue || undefined}>
              {overdue ? 'Просрочено · ' : <span className="sr-only">Срок: </span>}{deadline}
            </time>}
            {priority && <span className="tracker-list-priority">{priority} приоритет</span>}
          </div>}
        </div>
        <span className="tracker-task-status">{status}</span>
        <ChevronRight className="tracker-task-arrow" size={16} aria-hidden="true" />
      </MotionLink>;
    }

    const card = (
      <MotionLink className="tracker-task" data-state={state} to={`/tasks?${query}`} key={item.id} draggable={false}>
        <span className="tracker-state-icon" aria-hidden="true"><StatusIcon size={16} /></span>
        <div className="tracker-task-title">
          <strong>{item.title}</strong>
          <span title={assignees.join(', ') || undefined}>{origin}</span>
          {item.text && <p>{item.text}</p>}
        </div>
        <div className="tracker-task-meta">
          {progress.total > 0 ? <span className="tracker-completion">Подзадачи {progress.completed}/{progress.total}</span> :
            groupView && assignees.length > 0 && <span className="tracker-completion">{completed} из {assignees.length} готово</span>}
          {item.priority && <span className="tracker-priority" data-high={item.priority === 'Высокий' || undefined}>{item.priority}</span>}
          <span className="tracker-deadline" data-overdue={overdue || undefined}><Calendar size={14} aria-hidden="true" />{overdue ? `Просрочено · ${deadline}` : deadline}</span>
        </div>
        <ArrowRight className="tracker-task-arrow" size={16} aria-hidden="true" />
      </MotionLink>
    );
    const targets = taskBoard.columns.filter(column => column.id !== columnOf(item));
    if (!targets.length) return card;

    return (
      <motion.div className="tracker-movable" key={item.id} draggable={!busy} data-dragging={dragged?.id === item.id || undefined}
        layout={!reduced && 'position'} layoutId={reduced ? undefined : item.id}
        transition={{ layout: { type: 'spring', stiffness: 420, damping: 36 } }}
        onDragStartCapture={event => {
          if (changing.current) { event.preventDefault(); return; }
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/plain', item.id);
          setDragged({ id: item.id, targets });
          setMoveError('');
        }}
        onDragEndCapture={clearDrag}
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
      </motion.div>
    );
  };
  const panelActions = <div className="actions">
          {compact && query.isSuccess && <span className="ui-count-badge" title="Всего задач"><span className="sr-only">Всего задач: </span>{rows.length.toLocaleString('ru-RU')}</span>}
          {!compact && <TableExportButton name="Задачи" disabled={query.isPending || query.isError || !rows.length} sheets={[
            { name: 'Задачи', description: `${activeScope} · ${statusFilters.find(option => option.value === filter)?.label}${searchTerm ? ` · Поиск: ${search.trim()}` : ''}`, columns: ['Задача', 'Статус', 'Приоритет', 'Срок', 'Постановщик', 'Исполнители', 'Описание'], rows: rows.map(t => [t.title, statusOf(t), t.priority, t.dueDate?.slice(0, 10), t.creator?.name, t.assignments?.map(a => a.person.name).join('; ') || t.owners, t.text]) },
            { name: 'Исполнители', columns: ['Задача', 'Исполнитель', 'Статус', 'Начало', 'Завершение'], rows: rows.flatMap(t => (t.assignments || []).map(a => [t.title, a.person.name, a.status, a.startedAt, a.completedAt])) },
          ]} />}
          {compact && (
            <Link className="btn btn-light btn-sm" to="/tasks">
              Открыть трекер
            </Link>
          )}
          {manager && (
            <button type="button"
              className={`btn btn-primary${compact ? ' btn-sm' : ''}`}
              aria-label="Новая задача"
              onClick={() => setCreateOpen(true)}
            >
              <Plus size={16} />
              <span>Новая задача</span>
            </button>
          )}
        </div>;
  return (
    <section className={compact ? 'card tasks-panel tasks-panel-compact' : 'tasks-panel tasks-tracker'} aria-label={compact ? undefined : 'Трекер задач'}
      style={compact ? { '--task-preview-count': rows.length } as CSSProperties : undefined} data-scrollbar={compact ? undefined : 'hidden'}>
      {compact ? <div className="card-head">
        <h3>Мои задачи</h3>
        {panelActions}
      </div> : <>
        <header className="tracker-header">
          <h2>Трекер задач</h2>
          {panelActions}
        </header>
        {scopes.length === 1 ? <p className="tracker-scope-label">{scopes[0].label}</p> : <PillGlide className="tracker-scope" role="group" aria-label="Область задач">
          {scopes.map(tab => <button type="button" key={tab.value} aria-pressed={scope === tab.value} onClick={() => selectScope(tab.value)}>{tab.label}</button>)}
        </PillGlide>}
        <PillGlide className="tracker-summary" role="group" aria-label="Фильтры по статусу и сроку">
          {statusFilters.map(({ value, label, tone }) => <button type="button" key={value} data-tone={tone} aria-pressed={filter === value} onClick={() => setFilter(value)}>
            <span>{label}</span>
            <strong>{query.isPending || query.isError ? '—' : scopedRows.filter(item => matchesStatus(item, value)).length}</strong>
          </button>)}
        </PillGlide>
      </>}
      <Results {...(!compact ? { className: 'tracker-results' } : {})}>
      {!compact && <div className="tracker-tools">
        <SearchExpand className="tracker-search" aria-label="Найти задачу" placeholder="Найти задачу" value={search} onValueChange={setSearch} />
        <PillGlide className="tracker-view" role="group" aria-label="Вид задач">
          <button type="button" aria-pressed={!board} onClick={() => selectView(false)}><ClipboardList size={16} aria-hidden="true" />Список</button>
          <button type="button" data-tour="task-board" aria-pressed={board} onClick={() => selectView(true)}><Layers size={16} aria-hidden="true" />Доска</button>
        </PillGlide>
        {board && <button type="button" className="btn btn-light tracker-columns-button" disabled={busy || taskBoard.isPending || taskBoard.isError} onClick={() => setColumnsOpen(true)}><Settings size={16} /> Настроить столбцы</button>}
        {!board && <select className="tracker-sort" aria-label="Сортировка задач" value={sort} onChange={event => setSort(event.target.value as TaskSort)}>
          <option value="deadline">По сроку</option>
          <option value="priority">По приоритету</option>
          <option value="title">По названию</option>
        </select>}
      </div>}
      {board && !teamView && <p className="tracker-board-hint">Перетаскивайте карточки между столбцами. Статус «Назначено» сбрасывает прогресс{groupView ? ' по всем назначениям' : ' по вашему назначению'}.</p>}
      {board && teamView && <p className="tracker-board-hint">Перетаскивайте карточки в любую колонку. Перенос меняет статус назначений вашей команды.</p>}
      {board && moveError && <p className="tracker-move-error" role="alert">{moveError}</p>}
      {board && <span className="sr-only" role="status">{moveMessage}</span>}
      {query.isPending || (board && taskBoard.isPending) ? (
        <LoadingSkeleton variant={board ? "cards" : "list"} rows={compact || board ? 3 : 5} />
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
        compact ? <div className="dashboard-empty" role="status"><b>Нет задач</b></div> :
          <EmptyState title={hasFilters ? 'Подходящих задач нет' : 'Задач пока нет'}
            description={hasFilters ? 'Измените запрос или сбросьте фильтры.' : emptyDescription}
            action={hasFilters ? <button className="btn btn-light" type="button" onClick={() => { setFilter(''); setSearch(''); }}>Сбросить фильтры</button> : undefined} />
      ) : compact ? (
        <div className="tasks-list-slot">
          <motion.div layoutScroll className="tasks-list" role="region" aria-label="Список моих задач" tabIndex={rows.length > 3 ? 0 : undefined}>{rows.map(renderTask)}</motion.div>
        </div>
      ) : board ? (
        <LayoutGroup id={scope}>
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
        </LayoutGroup>
      ) : <div className="tracker-list">{rows.map(renderTask)}</div>}
      </Results>
      {columnsOpen && <TaskColumnsDialog key={scope} columns={taskBoard.columns} revision={taskBoard.revision} onClose={() => setColumnsOpen(false)} onSave={taskBoard.saveColumns} />}
      {preview !== undefined && createPortal(
        <motion.div aria-hidden="true" className="tracker-drag-preview" style={{ x: previewX, y: previewY }}>
          <span><GripVertical size={16} /><span>{preview}{overLane && <small>{dragged?.targets.find(column => column.id === overLane)?.title}</small>}</span></span>
        </motion.div>, document.body)}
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
          if (!compact && scope === 'mine' && personalTaskStatus(saved, user) === undefined) {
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
        title={task ? <div className="task-detail-heading"><h3>{task.title}</h3><span className="task-detail-status" data-state={taskState(detailStatus)}>{detailStatus}</span></div> : 'Задача'}
        className="modal tasks-detail"
      >
        <motion.div layoutScroll className="modal-body task-detail-body">
          {detail.isPending ? (
            <LoadingSkeleton rows={3} />
          ) : detail.isError ? (
            <p role="alert">Задача не найдена или недоступна.</p>
          ) : (
            task && (
              <>
                <dl className="tasks-metadata">
                  <div>
                    <dt><User size={15} aria-hidden="true" />{task.selfAssigned ? 'Исполнитель' : 'Постановщик'}</dt>
                    <dd>{task.creator?.name || (task.selfAssigned ? 'Вы' : 'Не указан')}</dd>
                  </div>
                  <div data-overdue={(task.dueDate && task.dueDate.slice(0, 10) < today && detailStatus !== 'Выполнено') || undefined}>
                    <dt><Calendar size={15} aria-hidden="true" />Срок</dt>
                    <dd>{task.dueDate ? formatDate(task.dueDate) : 'Без срока'}</dd>
                  </div>
                  <div>
                    <dt><Tags size={15} aria-hidden="true" />Приоритет</dt>
                    <dd>{task.priority}</dd>
                  </div>
                </dl>
                {task.text.trim() && <section className="task-detail-description" aria-label="Описание задачи">
                  <FileText size={17} aria-hidden="true" />
                  <div><h4>Описание</h4><p>{task.text}</p></div>
                </section>}
                {!!task.attachments?.length && <TaskAttachmentList key={task.id} taskId={task.id} files={task.attachments} team={teamView} />}
                {!!(canAddSelfSubtask || detailProgress.total || task.assignments?.length || (!task.selfAssigned && task.owners)) && <section className="task-detail-work" aria-label="Выполнение задачи">
                  {(canAddSelfSubtask || detailProgress.total > 0) && <header className="task-detail-progress" data-state={detailProgress.percent === 100 ? 'done' : 'active'}>
                    <div className="task-detail-progress-heading">
                      <ListChecks size={20} aria-hidden="true" />
                      <div>
                        <h4>{task.selfAssigned || groupView || (task.assignments?.length ?? 0) < 2 ? 'Подзадачи' : 'Мои подзадачи'}</h4>
                        {detailProgress.total > 0 && <p>Выполнено {detailProgress.completed} из {detailProgress.total}</p>}
                      </div>
                      {detailProgress.total > 0 && <strong>{detailProgress.percent}%</strong>}
                      {canAddSelfSubtask && <TaskSubtaskAdd key={task.id} busy={busy} label="Добавить подзадачу" onAdd={title => saveSubtask(task, { selfSubtasks: [{ title }] })} />}
                    </div>
                    {detailProgress.total > 0 && <div className="task-detail-progress-track" role="progressbar" aria-label="Выполнение подзадач" aria-valuemin={0} aria-valuemax={100} aria-valuenow={detailProgress.percent}>
                      <span className="motion-progress" style={{ transform: `scaleX(${detailProgress.percent / 100})` }} />
                    </div>}
                  </header>}
                  {!!task.selfSubtasks?.length && renderSubtasks(task, task.selfSubtasks, task.creatorId === user?.id, 'Мои подзадачи')}
                  {!!task.assignments?.length && <ul className="tasks-assignees" aria-label="Исполнители">
                    {task.assignments.map(assignment => {
                      const canChange = assignment.personId === user?.personId || (manager && task.creatorId === user?.id);
                      return <li key={assignment.id}>
                        <div className="tasks-assignee-summary">
                          <User size={16} aria-hidden="true" /><b>{assignment.person.name}</b>
                          {assignment.completedAt && <small>{formatDate(assignment.completedAt)}</small>}
                          <span className="task-detail-status" data-state={taskState(assignment.status)}>{assignment.status}</span>
                          {manager && <TaskSubtaskAdd busy={busy} label={`Добавить подзадачу: ${assignment.person.name}`} onAdd={title => saveSubtask(task, { subtasks: [{ title, personId: assignment.personId }] })} />}
                        </div>
                        {!!assignment.subtasks?.length && renderSubtasks(task, assignment.subtasks, canChange, `Подзадачи: ${assignment.person.name}`, assignment.personId)}
                      </li>;
                    })}
                  </ul>}
                  {!task.selfAssigned && !task.assignments?.length && task.owners && <div className="tasks-assignee-summary"><User size={16} aria-hidden="true" /><b>{task.owners}</b></div>}
                </section>}
              </>
            )
          )}
          {error && (
            <p role="alert" className="rejection-reason">
              {Array.isArray(error) ? error.join(', ') : error}
            </p>
          )}
        </motion.div>
        {task && (manager || myStatus === 'Назначено' || myStatus === 'В работе') && <div className="modal-foot">
          {manager && <ActionButton icon={<Pencil size={16} />} className="btn btn-light task-detail-edit" aria-label="Редактировать" title="Редактировать" disabled={busy} onClick={() => void openTaskEditor(task.id)}>
            Редактировать
          </ActionButton>}
          {id && myStatus === 'Назначено' && (
            <ActionButton icon={busy ? (<ActionSaveIcon size={18} />) : (<ArrowRight size={18} />)}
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
        </div>}
      </DialogShell>
    </section>
  );
}
