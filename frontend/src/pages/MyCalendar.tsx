import { contentLayout } from '../utils/contentLayout';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { planningApi } from '../api/planning';
import { useAuthStore } from '../store/auth';
import { portalDate } from '../utils/analytics';
import { formatDate } from '../utils/format';
import { EmptyState } from '../components/EmptyState';
import './MyCalendar.css';

export function MyCalendarPage() {
  const user = useAuthStore(s => s.user);
  const today = portalDate();
  const [month, setMonth] = useState(today.slice(0, 7));
  const query = useQuery({ queryKey: ['my-calendar', user?.id, month], queryFn: () => planningApi.myCalendar(month), enabled: !!user?.personId, refetchInterval: 15000 });
  const first = new Date(`${month}-01T12:00:00Z`);
  const offset = (first.getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const hasEntries = query.data && (query.data.plans.length || query.data.calendar.length || query.data.absences.length || query.data.tasks.length);
  const selectMonth = (value: string) => { if (/^\d{4}-(0[1-9]|1[0-2])$/.test(value) && value >= '1900-01' && value <= '2100-12') setMonth(value); };
  return <div className="page my-calendar" {...contentLayout(hasEntries ? count : 0, 'calendar')}>{user?.personId && <header className="page-header page-controls"><label>Месяц <input data-tour="calendar-month" aria-label="Месяц календаря" type="month" min="1900-01" max="2100-12" value={month} onChange={e => selectMonth(e.target.value)} /></label></header>}
    {!user?.personId ? <EmptyState title="Календарь пока недоступен" description="Для доступа администратор должен связать учётную запись с карточкой сотрудника." action={<Link className="btn btn-light" to="/profile">Открыть профиль</Link>} /> : query.isPending ? <p role="status">Загрузка календаря…</p> : query.isError ? <div className="alert alert-error" role="alert">Не удалось загрузить календарь. <button className="btn btn-light" onClick={() => void query.refetch()}>Повторить</button></div> : !hasEntries ? <EmptyState title="В календаре пока нет данных" description="Выберите другой месяц или проверьте календарь позже." /> : <>
    <p>{first.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' })} · {query.data.people[0]?.name || user.name}</p>
    <div className="my-calendar-grid">
      {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(day => <div className="my-calendar-weekday" key={day}>{day}</div>)}
      {Array.from({ length: offset }, (_, i) => <div className="my-calendar-spacer" key={`blank-${i}`} />)}
      {Array.from({ length: count }, (_, i) => {
        const date = `${month}-${String(i + 1).padStart(2, '0')}`;
        const plan = query.data.plans.find(p => p.date.slice(0, 10) === date);
        const working = plan?.isWorking ?? query.data.calendar.find(d => d.date === date)?.isWorking ?? false;
        const absence = query.data.absences.find(a => a.date === date)?.kind;
        const tasks = query.data.tasks.filter(t => t.dueDate.slice(0, 10) === date);
        return <section key={date} className={`my-calendar-day ${working ? '' : 'is-weekend'} ${date === today ? 'is-today' : ''}`} aria-label={formatDate(date)}>
          <time dateTime={date} aria-current={date === today ? 'date' : undefined}>{i + 1}</time>
          <p>{absence || (working ? 'Рабочий день' : 'Выходной')}</p>
          {working && !absence && <small>{plan ? `${plan.workStart}–${plan.workEnd}` : 'По общему графику'}</small>}
          {tasks.map(task => <Link key={task.id} to={`/tasks?task=${task.id}`} className={task.status === 'Выполнено' ? 'is-done' : ''}>{task.title}<small>{task.status}</small></Link>)}
        </section>;
      })}
    </div><p><Link to="/tasks">Открыть мои задачи</Link></p></>}
  </div>;
}
