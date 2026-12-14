import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, FileText, User, Clock } from '../icons';
import { TasksPanel } from '../components/TasksPanel';
import { StackedBars } from '../components/bencho/StackedBars';
import { ContextMeter } from '../components/bencho/ContextMeter';
import { RollingCounter } from '../components/bencho/RollingCounter';
import { workloadBars } from '../utils/benchoWorkload';
import { documentsApi } from '../api/documents';
import { globalTasksApi } from '../api/globalTasks';
import { personalTaskStatus } from '../utils/personalTasks';
import { portalDate, awaitingSignature } from '../utils/analytics';
import { documentTitle } from '../utils/documentSubjects';
import { useSelfProfile, initials, roleNames } from '../hooks/useSelfProfile';
import { TableExportButton } from '../components/TableExportButton';
import { documentSheets } from '../utils/documentExport';
import { formatDate } from '../utils/format';
import '../styles/dashboard.css';

function shiftedDate(date: string, offset: number) {
  const day = new Date(date + 'T12:00:00Z');
  day.setUTCDate(day.getUTCDate() + offset);
  return day.toISOString().slice(0, 10);
}

export function DashboardPage() {
  const [params] = useSearchParams();
  const { user, person, role } = useSelfProfile();
  const [weekOffset, setWeekOffset] = useState(0);
  const permissions = user?.permissions || [];
  const canReadDocuments = permissions.some(p => ['documents:self', 'documents:department', 'documents:company'].includes(p));
  const tasks = useQuery({ queryKey: ['global-tasks', user?.id, 'mine'], queryFn: globalTasksApi.getMine, refetchInterval: 15000 });
  const documents = useQuery({ queryKey: ['dashboard', user?.id, 'documents'], queryFn: () => documentsApi.getAll(), enabled: canReadDocuments });
  const statusOf = (task: NonNullable<typeof tasks.data>[number]) => personalTaskStatus(task, user)!;
  const rows = (tasks.data || []).filter(task => personalTaskStatus(task, user) !== undefined);
  const active = rows.filter(task => statusOf(task) !== 'Выполнено').sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
  const done = rows.length - active.length;
  const next = active.find(task => task.dueDate);
  const docs = documents.data || [];
  const queue = docs.filter(doc => awaitingSignature(doc) && (doc.approvalAccess?.canAct ?? doc.approverId === user?.id));
  const company = permissions.includes('dashboard:company') || permissions.includes('dashboard:area');
  const workingDocs = docs.filter(doc => !doc.rejected && !['Подписан', 'Завершено', 'Отклонено'].includes(doc.status) && (company || doc.authorId === user?.id || (doc.approvalAccess?.canAct ?? doc.approverId === user?.id))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const today = portalDate();
  const weekday = new Date(today + 'T12:00:00Z').getUTCDay();
  const start = shiftedDate(today, -((weekday + 6) % 7) + weekOffset * 7);
  const days = Array.from({ length: 7 }, (_, i) => shiftedDate(start, i));
  const name = person.data?.name || user?.name || 'Коллега';
  const greetingName = Object.values(roleNames).includes(name) || name === 'System Administrator' ? '' : name.split(' ')[0];
  const workload = rows.map(task => ({ dueDate: task.dueDate, status: statusOf(task) }));
  if (params.get('task')) return <Navigate to={'/tasks?task=' + params.get('task')} replace />;
  return <div className="personal-workspace">
    <header className="personal-welcome">
      <div><p className="personal-eyebrow">{new Date(today + 'T12:00:00Z').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'long', timeZone: 'UTC' })}</p><h2>Добрый день{greetingName && ', ' + greetingName}</h2></div>
      <div className="personal-totals"><Link to="/tasks"><strong>{tasks.isPending || tasks.isError ? '—' : <RollingCounter value={active.length} />}</strong><span>активных задач</span></Link>{canReadDocuments && <Link to="/service-docs?scope=queue"><strong>{documents.isPending || documents.isError ? '—' : <RollingCounter value={queue.length} />}</strong><span>на вашу подпись</span></Link>}</div>
    </header>
    <div className="personal-grid">
      <div className="personal-left-column"><section className="personal-card personal-identity" aria-label="Ваш профиль">
        <div className={'personal-portrait' + (person.data?.photo ? ' has-photo' : '')}>{person.data?.photo ? <img src={person.data.photo} alt="" /> : <span className="personal-monogram" aria-hidden="true">{initials(name)}</span>}<div><h3>{name}</h3>{person.data?.position && <p>{person.data.position}</p>}<p>{role}</p></div></div>
        <Link className="personal-card-link" to="/profile">Мой профиль <ArrowRight size={16} /></Link>
        {person.isError && <p className="personal-note" role="alert">Карточка сотрудника недоступна. <button className="link" onClick={() => void person.refetch()}>Повторить</button></p>}
      </section><section className="personal-card personal-shortcuts"><header><h3>Быстрый доступ</h3></header>{canReadDocuments && <><Link to="/documents/new"><FileText size={18} />Создать документ<ArrowRight size={15} /></Link><Link to="/service-docs?scope=mine"><FileText size={18} />Мои документы<ArrowRight size={15} /></Link></>}<Link to="/profile"><User size={18} />Мой профиль<ArrowRight size={15} /></Link></section></div>
      <section className="personal-card personal-progress"><header><h3>Мой прогресс</h3><Link to="/tasks" aria-label="Открыть все задачи"><ArrowRight size={17} /></Link></header>{tasks.isError ? <p role="alert">Не удалось загрузить. <button className="link" onClick={() => void tasks.refetch()}>Повторить</button></p> : <><p className="personal-progress-value"><strong>{tasks.isPending ? '—' : <RollingCounter value={done} />}</strong><span>из {rows.length} выполнено</span></p><div className="personal-progress-track" role="progressbar" aria-label="Выполненные задачи" aria-valuemin={0} aria-valuemax={Math.max(rows.length, 1)} aria-valuenow={done}><span style={{ width: (rows.length ? done / rows.length * 100 : 0) + '%' }} /></div></>}</section>
      <section className="personal-card personal-next"><header><h3>Ближайший срок</h3><Clock size={17} /></header>{tasks.isPending ? <p role="status">Загрузка…</p> : tasks.isError ? <p className="personal-note">Сроки временно недоступны</p> : next ? <Link to={'/tasks?task=' + next.id} className="personal-next-link"><strong>{formatDate(next.dueDate!)}</strong><span>{next.title}</span>{next.dueDate!.slice(0, 10) < today && <small>Просрочено</small>}</Link> : <div className="personal-next-link"><strong>Не назначен</strong></div>}</section>
      <div className="personal-task-column"><TasksPanel compact /></div>
      <section className="personal-card personal-week"><header><div><h3>Моя неделя</h3><p className="personal-note">{formatDate(start)} — {formatDate(days[6])}</p></div><div className="personal-week-controls"><button onClick={() => setWeekOffset(n => n - 1)} aria-label="Предыдущая неделя"><ChevronLeft size={16} /></button><button onClick={() => setWeekOffset(0)} disabled={weekOffset === 0}>Сегодня</button><button onClick={() => setWeekOffset(n => n + 1)} aria-label="Следующая неделя"><ChevronRight size={16} /></button></div></header>
        <div className="personal-week-days">{days.map(day => { const due = active.filter(task => task.dueDate?.slice(0, 10) === day); return <div key={day} className={'personal-week-day' + (day === today ? ' is-today' : '')}><time dateTime={day}><strong>{Number(day.slice(8))}</strong><span>{new Date(day + 'T12:00:00Z').toLocaleDateString('ru', { weekday: 'short', timeZone: 'UTC' })}</span></time>{due.slice(0, 2).map(task => <Link key={task.id} to={'/tasks?task=' + task.id} title={task.title}>{task.title}</Link>)}{due.length > 2 && <Link className="personal-week-more" to="/tasks">Ещё {due.length - 2}</Link>}</div>; })}</div>
      </section>
      {canReadDocuments && workingDocs.length > 0 && <section className="personal-card personal-documents"><header><h3>{company ? 'Документы в работе' : 'Мои документы в работе'}</h3><Link to={'/service-docs?scope=' + (company ? 'all' : 'mine')}>Все документы <ArrowRight size={15} /></Link></header>{workingDocs.slice(0, 3).map(doc => <Link key={doc.id} className="personal-document-row" to={'/service-docs?scope=' + (company ? 'all' : 'mine') + '&document=' + doc.id}><FileText size={17} /><span className="personal-document-title" title={documentTitle(doc)}>{documentTitle(doc)}</span><time dateTime={doc.createdAt}>{formatDate(doc.createdAt)}</time><span className="status">{doc.status}</span><ArrowRight size={15} /></Link>)}</section>}
    </div>
    {!tasks.isPending && !tasks.isError && <div className="bencho-workload"><section className="personal-card"><StackedBars compact daily={workloadBars(workload, today)} weekly={workloadBars(workload, today, true)} /></section><section className="personal-card personal-distribution"><header><h3>Распределение задач</h3></header><ContextMeter items={['Назначено', 'В работе', 'Выполнено', 'Другие'].map((label, index) => ({ label, value: rows.filter(task => index === 3 ? !['Назначено', 'В работе', 'Выполнено'].includes(statusOf(task)) : statusOf(task) === label).length }))} /></section></div>}
    {canReadDocuments && <footer className="personal-footer"><TableExportButton disabled={!documents.data} name={'Обзор-' + today} sheets={documentSheets(docs)} /></footer>}
  </div>;
}
