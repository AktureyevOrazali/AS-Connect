import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, ClipboardList, FileText, MessageCircle, Plus, User, Clock } from '../icons';
import { calendarTimeLabel } from '../components/CalendarEventDetails';
import { DialogShell } from '../components/DialogShell';
import { TasksPanel } from '../components/TasksPanel';
import { StackedBars } from '../components/bencho/StackedBars';
import { ContextMeter } from '../components/bencho/ContextMeter';
import { RollingCounter } from '../components/bencho/RollingCounter';
import { tasksDueInRange, workloadBars, type PlotBar } from '../utils/benchoWorkload';
import { documentsApi } from '../api/documents';
import { globalTasksApi } from '../api/globalTasks';
import { planningApi } from '../api/planning';
import { personalTaskStatus } from '../utils/personalTasks';
import { portalDate, awaitingSignature } from '../utils/analytics';
import { documentTitle } from '../utils/documentSubjects';
import { useSelfProfile, initials, roleNames } from '../hooks/useSelfProfile';
import { formatDate } from '../utils/format';
import { dateAt, mondayOf, shiftDay } from '../utils/calendarWeek';
import { calendarPath, canAccessPath } from '../router/sections';
import '../styles/dashboard.css';

const deadlineDate = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeZone: 'UTC' });

export function DashboardPage() {
  const [params] = useSearchParams();
  const { user, person, role } = useSelfProfile();
  const [weekOffset, setWeekOffset] = useState(0);
  const [deadlineRange, setDeadlineRange] = useState<Pick<PlotBar, 'startDate' | 'endDate'>>();
  const [selectedTaskId, setSelectedTaskId] = useState<string>();
  const permissions = user?.permissions || [];
  const canReadDocuments = permissions.some(p => ['documents:self', 'documents:department', 'documents:company'].includes(p));
  const canOpenChats = canAccessPath('/community', permissions);
  const tasks = useQuery({ queryKey: ['global-tasks', user?.id, 'mine'], queryFn: globalTasksApi.getMine, refetchInterval: 15000 });
  const documents = useQuery({ queryKey: ['dashboard', user?.id, 'documents'], queryFn: () => documentsApi.getAll(), enabled: canReadDocuments });
  const statusOf = (task: NonNullable<typeof tasks.data>[number]) => personalTaskStatus(task, user)!;
  const rows = (tasks.data || []).filter(task => personalTaskStatus(task, user) !== undefined);
  const active = rows.filter(task => statusOf(task) !== 'Выполнено').sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
  const done = rows.length - active.length;
  const mobileTasks = [...active, ...rows.filter(task => statusOf(task) === 'Выполнено')];
  const next = active.find(task => task.dueDate);
  const docs = documents.data || [];
  const queue = docs.filter(doc => awaitingSignature(doc) && (doc.approvalAccess?.canAct ?? doc.approverId === user?.id));
  const company = permissions.includes('dashboard:company') || permissions.includes('dashboard:area');
  const workingDocs = docs.filter(doc => !doc.rejected && !['Подписан', 'Завершено', 'Отклонено'].includes(doc.status) && (company || doc.authorId === user?.id || (doc.approvalAccess?.canAct ?? doc.approverId === user?.id))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const today = portalDate();
  const start = shiftDay(mondayOf(today), weekOffset * 7);
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(start, i));
  const events = useQuery({
    queryKey: ['calendar-events', user?.id, start],
    queryFn: () => planningApi.calendarEvents({ week: start }),
    enabled: !!user?.id,
    refetchInterval: 15000,
  });
  const weekAgenda = `${calendarPath}?view=agenda&week=${start}`;
  const todayAgenda = `${calendarPath}?view=agenda&week=${mondayOf(today)}`;
  const todayEvents = (events.data ?? []).filter(event => event.day === today);
  const name = person.data?.name || user?.name || 'Коллега';
  const greetingName = Object.values(roleNames).includes(name) || name === 'System Administrator' ? '' : name.split(' ')[0];
  const workload = rows.map(task => ({ id: task.id, title: task.title, dueDate: task.dueDate, status: statusOf(task) }));
  const selectedTasks = deadlineRange ? tasksDueInRange(workload, deadlineRange.startDate, deadlineRange.endDate)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title, 'ru')) : [];
  if (params.get('task')) return <Navigate to={'/tasks?task=' + params.get('task')} replace />;
  return <div className="personal-workspace">
    <header className="personal-welcome">
      <div><p className="personal-eyebrow">{new Date(today + 'T12:00:00Z').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'long', timeZone: 'UTC' })}</p><h2>Добрый день{greetingName && ', ' + greetingName}</h2></div>
      <div className="personal-totals"><Link to="/tasks"><strong>{tasks.isPending || tasks.isError ? '—' : <RollingCounter value={active.length} />}</strong><span>активных задач</span></Link>{canReadDocuments && <Link to="/service-docs?scope=queue"><strong>{documents.isPending || documents.isError ? '—' : <RollingCounter value={queue.length} />}</strong><span>на вашу подпись</span></Link>}</div>
    </header>
    <div className="personal-mobile-home">
      {(canReadDocuments || canOpenChats) && <nav className="personal-mobile-shortcuts" aria-label="Быстрые действия">
        {canReadDocuments && <>
          <Link to="/documents/new"><span><Plus size={22} aria-hidden="true" /></span>Новый документ</Link>
          <Link to="/service-docs?scope=mine"><span><FileText size={21} aria-hidden="true" /></span>Мои документы</Link>
        </>}
        {canOpenChats && <Link to="/community"><span><MessageCircle size={21} aria-hidden="true" /></span>Чаты</Link>}
      </nav>}
      <section aria-labelledby="mobile-home-tasks">
        <header><h3 id="mobile-home-tasks">Мои задачи</h3><Link to="/tasks">{tasks.isSuccess && <span className="ui-count-badge" title="Всего задач"><span className="sr-only">Всего задач: </span>{rows.length.toLocaleString('ru-RU')}</span>}Все задачи <ChevronRight size={15} aria-hidden="true" /></Link></header>
        <div className="personal-mobile-list personal-mobile-tasks" role="region" aria-labelledby="mobile-home-tasks" tabIndex={rows.length > 3 ? 0 : undefined}>
          {tasks.isPending ? <LoadingSkeleton rows={2} /> : tasks.isError ? <p role="alert">Не удалось загрузить задачи. <button type="button" className="link" onClick={() => void tasks.refetch()}>Повторить</button></p>
            : mobileTasks.length ? <ul>{mobileTasks.map(task => <li key={task.id}><Link to={`/tasks?task=${encodeURIComponent(task.id)}`}>
              <ClipboardList size={18} aria-hidden="true" /><span><span title={task.title}>{task.title}</span><small>{statusOf(task)}{task.dueDate && ` · ${formatDate(task.dueDate)}`}</small></span><ChevronRight size={16} aria-hidden="true" />
            </Link></li>)}</ul> : <p>Нет задач</p>}
        </div>
      </section>
      <section aria-labelledby="mobile-home-calendar">
        <header><h3 id="mobile-home-calendar">Сегодня</h3><Link to={todayAgenda}>Календарь <ChevronRight size={15} aria-hidden="true" /></Link></header>
        <div className="personal-mobile-list">
          {weekOffset !== 0 ? <Link className="personal-mobile-agenda" to={todayAgenda}><CalendarDays size={18} aria-hidden="true" />Открыть повестку</Link>
            : events.isPending ? <LoadingSkeleton rows={2} /> : events.isError ? <p role="alert">Не удалось загрузить события. <button type="button" className="link" onClick={() => void events.refetch()}>Повторить</button></p>
            : todayEvents.length ? <ul>{todayEvents.slice(0, 3).map(event => <li key={event.id}><Link to={todayAgenda}>
              <CalendarDays size={18} aria-hidden="true" /><span>{event.title}<small>{calendarTimeLabel(event.startMinute)}</small></span><ChevronRight size={16} aria-hidden="true" />
            </Link></li>)}</ul> : <p>На сегодня ничего не запланировано</p>}
        </div>
      </section>
    </div>
    <div className="personal-grid">
      <div className="personal-left-column"><section className="personal-card personal-identity" aria-label="Ваш профиль">
        <div className={'personal-portrait' + (person.data?.photo ? ' has-photo' : '')}>{person.data?.photo ? <img src={person.data.photo} alt="" /> : <span className="personal-monogram" aria-hidden="true">{initials(name)}</span>}<div><h3>{name}</h3>{person.data?.position && <p>{person.data.position}</p>}<p>{role}</p></div></div>
        <Link className="personal-card-link" to="/profile">Мой профиль <ArrowRight size={16} /></Link>
        {person.isError && <p className="personal-note" role="alert">Карточка сотрудника недоступна. <button className="link" onClick={() => void person.refetch()}>Повторить</button></p>}
      </section><section className="personal-card personal-shortcuts"><header><h3>Быстрый доступ</h3></header>{canReadDocuments && <><Link to="/documents/new"><FileText size={18} />Создать документ<ArrowRight size={15} /></Link><Link to="/service-docs?scope=mine"><FileText size={18} />Мои документы<ArrowRight size={15} /></Link></>}<Link to="/profile"><User size={18} />Мой профиль<ArrowRight size={15} /></Link></section></div>
      <section className="personal-card personal-progress"><header><h3>Мой прогресс</h3><Link to="/tasks" aria-label="Открыть все задачи"><ArrowRight size={17} /></Link></header>{tasks.isError ? <p role="alert">Не удалось загрузить. <button className="link" onClick={() => void tasks.refetch()}>Повторить</button></p> : <><p className="personal-progress-value"><strong>{tasks.isPending ? '—' : <RollingCounter value={done} />}</strong><span>из {rows.length} выполнено</span></p><div className="personal-progress-track" role="progressbar" aria-label="Выполненные задачи" aria-valuemin={0} aria-valuemax={Math.max(rows.length, 1)} aria-valuenow={done}><span className="motion-progress" style={{ transform: `scaleX(${rows.length ? done / rows.length : 0})` }} /></div></>}</section>
      <section className="personal-card personal-next"><header><h3>Ближайший срок</h3><Clock size={17} /></header>{tasks.isPending ? <LoadingSkeleton rows={2} /> : tasks.isError ? <p className="personal-note">Сроки временно недоступны</p> : next ? <button type="button" aria-haspopup="dialog" className="personal-next-link" onClick={() => setSelectedTaskId(next.id)}><strong>{formatDate(next.dueDate!)}</strong><span>{next.title}</span>{next.dueDate!.slice(0, 10) < today && <small>Просрочено</small>}</button> : <div className="personal-next-link"><strong>Не назначен</strong></div>}</section>
      <div className="personal-task-column"><TasksPanel compact taskId={selectedTaskId} onCloseTask={() => setSelectedTaskId(undefined)} /></div>
      <section className="personal-card personal-week"><header><div><h3>Моя неделя</h3><p className="personal-note">{formatDate(start)} — {formatDate(days[6])}</p></div><div className="personal-week-controls"><button onClick={() => setWeekOffset(n => n - 1)} aria-label="Предыдущая неделя"><ChevronLeft size={16} /></button><button onClick={() => setWeekOffset(0)} disabled={weekOffset === 0}>Сегодня</button><button onClick={() => setWeekOffset(n => n + 1)} aria-label="Следующая неделя"><ChevronRight size={16} /></button></div></header>
        {events.isError && <p className="personal-note" role="alert">Не удалось загрузить события. <button className="link" onClick={() => void events.refetch()}>Повторить</button></p>}
        <div className="personal-week-days" key={start}>{days.map(day => {
          const due = active.filter(task => task.dueDate?.slice(0, 10) === day);
          const dayEvents = events.data?.filter(event => event.day === day) ?? [];
          return <div key={day} className={'personal-week-day' + (day === today ? ' is-today' : '')}>
            <time dateTime={day}><strong>{Number(day.slice(8))}</strong><span>{dateAt(day).toLocaleDateString('ru', { weekday: 'short', timeZone: 'UTC' })}</span></time>
            {dayEvents.slice(0, 2).map(event => {
              const label = `${calendarTimeLabel(event.startMinute)} ${event.title}`;
              return <Link key={event.id} className="personal-week-event" to={weekAgenda} title={label}>{label}</Link>;
            })}
            {dayEvents.length > 2 && <Link to={weekAgenda}>Ещё событий: {dayEvents.length - 2}</Link>}
            {due.slice(0, 2).map(task => <button key={task.id} type="button" aria-haspopup="dialog" className="personal-week-task" title={task.title} onClick={() => setSelectedTaskId(task.id)}>{task.title}</button>)}
            {due.length > 2 && <Link className="personal-week-more" to="/tasks">Ещё {due.length - 2}</Link>}
          </div>;
        })}</div>
      </section>
      {canReadDocuments && workingDocs.length > 0 && <section className="personal-card personal-documents"><header><h3>{company ? 'Документы в работе' : 'Мои документы в работе'}</h3><Link to={'/service-docs?scope=' + (company ? 'all' : 'mine')}>Все документы <ArrowRight size={15} /></Link></header>{workingDocs.slice(0, 3).map(doc => <Link key={doc.id} className="personal-document-row" to={'/service-docs?scope=' + (company ? 'all' : 'mine') + '&document=' + doc.id}><FileText size={17} /><span className="personal-document-title" title={documentTitle(doc)}>{documentTitle(doc)}</span><time dateTime={doc.createdAt}>{formatDate(doc.createdAt)}</time><span className="status">{doc.status}</span><ArrowRight size={15} /></Link>)}</section>}
    </div>
    {!tasks.isPending && !tasks.isError && <div className="bencho-workload"><section className="personal-card"><StackedBars compact daily={workloadBars(workload, today)} weekly={workloadBars(workload, today, true)} onSelect={setDeadlineRange} /></section><section className="personal-card personal-distribution"><header><h3>Распределение задач</h3></header><ContextMeter items={['Назначено', 'В работе', 'Выполнено', 'Другие'].map((label, index) => ({ label, value: rows.filter(task => index === 3 ? !['Назначено', 'В работе', 'Выполнено'].includes(statusOf(task)) : statusOf(task) === label).length }))} /></section></div>}
    {deadlineRange && <DialogShell isOpen onClose={() => setDeadlineRange(undefined)} title={deadlineRange.startDate === deadlineRange.endDate
      ? `Задачи на ${deadlineDate.format(dateAt(deadlineRange.startDate))}`
      : `Задачи с ${deadlineDate.format(dateAt(deadlineRange.startDate))} по ${deadlineDate.format(dateAt(deadlineRange.endDate))}`}>
      <div className="modal-body">
        {selectedTasks.length === 0 ? <p>На выбранный период задач нет.</p> : <ul className="deadline-task-list" role="list">
          {selectedTasks.map(task => <li key={task.id}>
            <button type="button" aria-haspopup="dialog" onClick={() => setSelectedTaskId(task.id)}>
              <span><strong>{task.title}</strong><small><time dateTime={task.dueDate.slice(0, 10)}>{deadlineDate.format(dateAt(task.dueDate.slice(0, 10)))}</time> · {task.status}</small></span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </li>)}
        </ul>}
      </div>
    </DialogShell>}
  </div>;
}
