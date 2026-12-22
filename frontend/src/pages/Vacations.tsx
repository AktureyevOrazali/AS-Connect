import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarMonthNavigation } from '../components/CalendarMonthNavigation';
import { DialogShell } from '../components/DialogShell';
import { FilterBar } from '../components/FilterBar';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { TableExportButton } from '../components/TableExportButton';
import { VacationModal } from '../components/VacationModal';
import { VacationBalances } from '../components/VacationBalances';
import { Plus } from '../icons';
import { canSeeVacationBalances } from '../router/sections';
import { vacationsApi, type Vacation } from '../api/vacations';
import { departmentsApi } from '../api/departments';
import type { Department } from '../types';
import { useAuthStore } from '../store/auth';
import { formatDate } from '../utils/format';
import { portalDate } from '../utils/analytics';
import { calendarMonthDays } from '../utils/calendarMonth';
import { calendarDays } from '../utils/hrDocuments';
import { vacationStatuses, vacationTone } from '../utils/vacationCalendar';
import type { CalendarPeriod } from './MyCalendar';
import '../styles/vacations.css';

export function VacationsPage({ calendarPicker, ...period }: CalendarPeriod & { calendarPicker: ReactNode }) {
  const role = useAuthStore(state => state.user?.role);
  const [params, setParams] = useSearchParams();
  const canSeeBalances = canSeeVacationBalances(role);
  const balancesActive = canSeeBalances && params.get('view') === 'balances';
  const toggleBalances = () => {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      if (balancesActive) next.delete('view');
      else next.set('view', 'balances');
      return next;
    });
  };
  const controls = <>
    {calendarPicker}
    {canSeeBalances && <button type="button" className="btn btn-light" onClick={toggleBalances}>
      {balancesActive ? 'График отпусков' : 'Остатки'}
    </button>}
  </>;
  return balancesActive ? <>
    <div className="calendar-toolbar vacation-balances-toolbar"><div className="calendar-toolbar-actions">{controls}</div></div>
    <VacationBalances />
  </> : <VacationCalendar {...period} controls={controls} />;
}

function VacationCalendar({ month, onMonthChange, controls }: CalendarPeriod & { controls: ReactNode }) {
  const [vacations, setVacations] = useState<Vacation[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [organizationFilter, setOrganizationFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [editor, setEditor] = useState<{ vacation?: Vacation }>();
  const [selected, setSelected] = useState<Vacation>();
  const days = calendarMonthDays(month);
  const today = portalDate();
  const load = () => {
    setLoading(true);
    setError('');
    Promise.all([vacationsApi.getAll(), departmentsApi.getAll()]).then(([entries, units]) => {
      setVacations(entries);
      setDepartments(units);
    }).catch(() => setError('Не удалось загрузить график отпусков')).finally(() => setLoading(false));
  };
  useEffect(load, []);

  const organizations = [...new Map(departments.flatMap(d => d.organization ? [[d.organization.id, d.organization] as const] : [])).values()]
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  const visibleDepartments = departments.filter(d => !organizationFilter || d.organization?.id === organizationFilter);
  const filtered = useMemo(() => {
    const units = new Map(departments.map(department => [department.id, department]));
    const term = search.trim().toLocaleLowerCase('ru');
    return vacations.flatMap(vacation => {
      const department = units.get(vacation.departmentId) || vacation.department;
      const start = vacation.startDate.slice(0, 10);
      const end = vacation.endDate.slice(0, 10);
      if ((departmentFilter && vacation.departmentId !== departmentFilter) ||
        (organizationFilter && department?.organization?.id !== organizationFilter) ||
        (statusFilter && vacation.status !== statusFilter) ||
        !`${vacation.person?.name || ''} ${vacation.person?.position || ''} ${department?.name || ''}`.toLocaleLowerCase('ru').includes(term) ||
        end < start || end < `${month}-01` || start > `${month}-31`) return [];
      return [{ vacation: { ...vacation, department }, start, end }];
    }).sort((a, b) => a.start.localeCompare(b.start) || a.vacation.person.name.localeCompare(b.vacation.person.name, 'ru'));
  }, [vacations, departments, month, departmentFilter, organizationFilter, statusFilter, search]);

  const resetFilters = () => {
    setSearch('');
    setOrganizationFilter('');
    setDepartmentFilter('');
    setStatusFilter('');
  };
  return <div className="vacations-workspace">
    <header className="calendar-toolbar month-register-toolbar">
      <CalendarMonthNavigation month={month} onMonthChange={onMonthChange} label="Месяц отпусков" max="2199-12" />
      <div className="calendar-toolbar-actions">
        {controls}
        <FilterBar title="Фильтры отпусков" activeCount={[search, organizationFilter, departmentFilter, statusFilter].filter(Boolean).length} onReset={resetFilters} search={null}>
          <input type="search" aria-label="Поиск сотрудника" placeholder="Сотрудник или подразделение" value={search} onChange={event => setSearch(event.target.value)} />
          <select aria-label="Организация" value={organizationFilter} onChange={event => { setOrganizationFilter(event.target.value); setDepartmentFilter(''); }}>
            <option value="">Все организации</option>
            {organizations.map(organization => <option key={organization.id} value={organization.id}>{organization.name}</option>)}
          </select>
          <select aria-label="Подразделение" value={departmentFilter} onChange={event => setDepartmentFilter(event.target.value)}>
            <option value="">Все подразделения</option>
            {visibleDepartments.map(department => <option key={department.id} value={department.id}>{department.name}</option>)}
          </select>
          <select aria-label="Статус отпуска" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
            <option value="">Все статусы</option>
            {vacationStatuses.map(status => <option key={status}>{status}</option>)}
          </select>
        </FilterBar>
        <TableExportButton name={`Отпуска-${month}`} disabled={loading || !!error || !filtered.length} sheets={[{
          name: 'Отпуска',
          columns: ['Сотрудник', 'Подразделение', 'Начало', 'Окончание', 'Статус'],
          rows: filtered.map(({ vacation, start, end }) => [vacation.person.name, vacation.department?.name, start, end, vacation.status]),
        }]} />
      </div>
      <button type="button" className="btn btn-primary calendar-create" aria-label="Новый отпуск" onClick={() => setEditor({})}><Plus size={16} aria-hidden="true" /> Отпуск</button>
    </header>
    {error ? <div className="notice" role="alert">{error} <button type="button" className="btn btn-light" onClick={load}>Повторить</button></div>
      : loading ? <LoadingSkeleton variant="calendar" rows={4} label="Загрузка графика отпусков" />
      : <>
        <section className="month-calendar-scroll vacation-month" role="region" aria-label="Календарь отпусков">
          <div className="month-calendar-grid">
            {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(day => <div key={day} className="month-calendar-weekday">{day}</div>)}
            {days.map((day, index) => {
              const entries = filtered.filter(({ start, end }) => day >= start && day <= end);
              return <div key={day} className={`month-calendar-day${!day.startsWith(month) ? ' is-outside' : ''}${index % 7 > 4 ? ' is-weekend' : ''}${day === today ? ' is-today' : ''}`}>
                <div className="vacation-day-head">
                  <time className="month-calendar-date" dateTime={day} aria-current={day === today ? 'date' : undefined}>{Number(day.slice(8))}</time>
                  {entries.length > 1 && <small title={`Отпусков: ${entries.length}`}>{entries.length}</small>}
                </div>
                {entries.map(({ vacation }) => <button key={vacation.id} type="button" className={`month-calendar-entry vacation-${vacationTone(vacation.status)}`}
                  title={`${vacation.person.name} · ${vacation.status}`} onClick={() => setSelected(vacation)}>
                  {vacation.person.name}
                </button>)}
              </div>;
            })}
          </div>
        </section>
        <div className="month-calendar-agenda" role="region" aria-label="Отпуска выбранного месяца">
          {filtered.map(({ vacation, start, end }) => <button type="button" key={vacation.id} className={`month-agenda-item vacation-${vacationTone(vacation.status)}`} onClick={() => setSelected(vacation)}>
            <span>{formatDate(start)} — {formatDate(end)}</span>
            <strong>{vacation.person.name}</strong>
            <small>{vacation.status}</small>
          </button>)}
        </div>
        <div className="vacation-calendar-caption">
          <span>{filtered.length ? `Отпусков за месяц: ${filtered.length}` : 'Нет отпусков за выбранный месяц'}</span>
          {filtered.length > 0 && <div className="vacation-calendar-legend">{vacationStatuses.map(status => <span key={status}><i className={`vacation-${vacationTone(status)}`} />{status}</span>)}</div>}
        </div>
      </>}
    {selected && <VacationPreview vacation={selected} onClose={() => setSelected(undefined)} onEdit={() => {
      setEditor({ vacation: selected });
      setSelected(undefined);
    }} />}
    {editor && <VacationModal isOpen vacation={editor.vacation} onClose={() => setEditor(undefined)} onSaved={load} />}
  </div>;
}

function VacationPreview({ vacation, onClose, onEdit }: { vacation: Vacation; onClose: () => void; onEdit: () => void }) {
  const duration = calendarDays(vacation.startDate, vacation.endDate);
  return <DialogShell isOpen title="Отпуск" onClose={onClose} className="calendar-event-detail">
    <div className="modal-body">
      <dl className="calendar-event-summary">
        <div><dt>Сотрудник</dt><dd>{vacation.person.name}</dd></div>
        {vacation.department?.name && <div><dt>Подразделение</dt><dd>{vacation.department.name}</dd></div>}
        <div><dt>Даты</dt><dd>{formatDate(vacation.startDate)} — {formatDate(vacation.endDate)}</dd></div>
        {duration > 0 && <div><dt>Длительность</dt><dd>{duration} календ. дн.</dd></div>}
        <div><dt>Статус</dt><dd>{vacation.status}</dd></div>
      </dl>
    </div>
    {(vacation.orderId || !vacation.readOnly) && <div className="modal-foot">
      {vacation.orderId
        ? <Link className="btn btn-light" to={`/service-docs?document=${vacation.orderId}`}>Открыть приказ</Link>
        : <button className="btn btn-light" type="button" onClick={onEdit}>Редактировать</button>}
    </div>}
  </DialogShell>;
}
