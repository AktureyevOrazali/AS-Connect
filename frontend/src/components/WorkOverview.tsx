import { LoadingSkeleton } from './LoadingSkeleton';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { operationsApi } from '../api/operations';
import { ArrowRight } from '../icons';
import { portalDate } from '../utils/analytics';
import { formatCurrency, formatDate } from '../utils/format';
import { PageSummary } from './PageSummary';
import { vacationsCalendarPath } from '../router/sections';

export function WorkOverview({ userId }: { userId: string }) {
  const [month, setMonth] = useState(() => portalDate().slice(0, 7));
  const query = useQuery({
    queryKey: ['work-overview', userId, month],
    queryFn: () => operationsApi.workOverview(month),
    refetchInterval: 30_000,
  });
  const data = query.isError ? undefined : query.data;
  const title = data?.kind === 'hr' ? 'Кадровая сводка'
    : data?.kind === 'finance' ? 'Сводка по авансам'
    : data?.kind === 'team' ? 'Сводка по команде' : 'Рабочая сводка';

  return <section className="personal-card work-overview" aria-labelledby="work-overview-title">
    <header className="work-overview-header">
      <div>
        <h3 id="work-overview-title">{title}</h3>
        {data?.kind === 'team' && <p>{data.name}</p>}
      </div>
      {data?.kind !== 'unassigned' && <label className="work-overview-period">
        Месяц отчёта
        <input type="month" min="1900-01" max="2199-12" value={month} onChange={event => {
          if (/^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/.test(event.target.value)) setMonth(event.target.value);
        }} />
      </label>}
    </header>
    {query.isPending && <LoadingSkeleton variant="cards" rows={3} label="Загрузка сводки" />}
    {query.isError && <p role="alert">Не удалось загрузить сводку. <button type="button" className="link" onClick={() => void query.refetch()}>Повторить</button></p>}
    {data?.kind === 'unassigned' && <p>Область руководства не назначена. После назначения здесь появятся задачи и показатели команды.</p>}
    {data?.kind === 'team' && <>
      <PageSummary label="Задачи команды" items={[
        { label: 'Открытые задачи', value: data.tasks.active },
        { label: 'Просроченные задачи', value: data.tasks.overdue, tone: data.tasks.overdue ? 'warning' : undefined },
        { label: 'Задач завершено за месяц', value: data.tasks.completed },
      ]} />
      <PageSummary label="Сотрудники и документы" items={[
        { label: 'Действующие сотрудники', value: data.employees },
        { label: 'В отпуске сегодня', value: data.onLeave },
        { label: 'Документы в согласовании', value: data.pending },
        { label: 'Документов подписано за месяц', value: data.signed },
      ]} />
      {data.nextTasks.length > 0 && <ul className="work-overview-tasks" aria-label="Ближайшие сроки команды">
        {data.nextTasks.map(task => <li key={task.id}>
          <Link to={`/tasks?scope=${data.scope === 'company' ? 'company' : 'team'}&task=${task.id}`}>
            <span><strong>{task.title}</strong><small>{task.owners}</small></span>
            <time dateTime={task.dueDate}>{formatDate(task.dueDate)}</time>
          </Link>
        </li>)}
      </ul>}
      <div className="work-overview-links">
        <Link to={`/tasks?scope=${data.scope === 'company' ? 'company' : 'team'}`}>Все задачи команды <ArrowRight size={16} /></Link>
        <Link to="/timesheet">Табель <ArrowRight size={16} /></Link>
      </div>
    </>}
    {data?.kind === 'hr' && <>
      <PageSummary label="Отпуска и кадровые приказы" items={[
        { label: 'В отпуске сегодня', value: data.onLeave },
        { label: 'Отпусков по приказам в месяце', value: data.vacationOrders },
        { label: 'Заявлений ожидают приказа', value: data.awaitingOrder },
        { label: 'Приказы на подписи', value: data.pending },
        { label: 'Приказов подписано за месяц', value: data.signed },
      ]} />
      <div className="work-overview-links">
        <Link to={`${vacationsCalendarPath}&month=${month}`}>Календарь отпусков <ArrowRight size={16} /></Link>
        <Link to="/hr">Кадровые документы <ArrowRight size={16} /></Link>
      </div>
    </>}
    {data?.kind === 'finance' && <>
      <PageSummary label="Авансовые отчёты" items={[
        { label: 'Отчёты на проверке и подписи', value: data.pending },
        { label: 'Отчётов проведено с ЭЦП за месяц', value: data.posted },
        { label: 'Проведено с ЭЦП за месяц', value: formatCurrency(data.postedAmount) },
      ]} />
      <PageSummary label="Движение авансов" items={[
        { label: 'Выдано всего', value: formatCurrency(data.issued) },
        { label: 'Проведено расходов всего', value: formatCurrency(data.expenses) },
        { label: 'Возвращено всего', value: formatCurrency(data.returned) },
        { label: 'Остаток по авансам', value: formatCurrency(data.balance) },
      ]} />
      <div className="work-overview-links"><Link to="/advance-ledger">Учёт авансов и отчёты <ArrowRight size={16} /></Link></div>
    </>}
  </section>;
}
