import { contentLayout } from '../utils/contentLayout';
import { CalendarDays as ActionCalendarDaysIcon, RefreshCw as ActionRefreshCwIcon } from '../icons';
import { ActionButton } from '../components/ActionButton';
import { FilterBar } from '../components/FilterBar';
import { TableExportButton } from '../components/TableExportButton';
import { Plus, ChevronLeft, ChevronRight } from '../icons';
import { EmployeeTableRows, EmployeeName } from '../components/EmployeeDirectory';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { canSeeVacationBalances } from '../router/sections';
import { vacationsApi, type Vacation } from '../api/vacations';
import { departmentsApi } from '../api/departments';
import type { Department } from '../types';
import { VacationModal } from '../components/VacationModal';
import { VacationBalances } from '../components/VacationBalances';
import { useAuthStore } from '../store/auth';
import { TableScrollControls } from '../components/TableScrollControls';
import { formatDate } from '../utils/format';
import { portalDate } from '../utils/analytics';
import { monthDays, shiftMonth, vacationLanes, vacationStatuses, vacationTone } from '../utils/vacationCalendar';
import '../styles/vacations.css';

const currentMonth = () => portalDate().slice(0, 7);
export function VacationsPage() {
  const role = useAuthStore(state => state.user?.role);
  const [params, setParams] = useSearchParams();
  const canSeeBalances = canSeeVacationBalances(role);
  const view = canSeeBalances && params.get('view') === 'balances' ? 'balances' : 'calendar';
  const setView = (next: typeof view) => {
    if (next === view) return;
    setParams(previous => {
      const params = new URLSearchParams(previous);
      if (next === 'calendar') params.delete('view');
      else params.set('view', next);
      return params;
    });
  };
  return <>
    {canSeeBalances && <div className="tabs" role="group" aria-label="Разделы отпусков">
      <button type="button" className={`tab${view === 'calendar' ? ' active' : ''}`} aria-pressed={view === 'calendar'} onClick={() => setView('calendar')}>График отпусков</button>
      <button type="button" className={`tab${view === 'balances' ? ' active' : ''}`} aria-pressed={view === 'balances'} onClick={() => setView('balances')}>Остатки отпусков</button>
    </div>}
    {canSeeBalances && view === 'balances' ? <VacationBalances /> : <VacationCalendar />}
  </>;
}

function VacationCalendar() {
  const [vacations, setVacations] = useState<Vacation[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [month, setMonth] = useState(currentMonth);
  const [organizationFilter, setOrganizationFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [selected, setSelected] = useState<Vacation>();
  const scroll = useRef<HTMLDivElement>(null);
  const days = useMemo(() => monthDays(month), [month]);
  const today = portalDate();
  const load = () => {
    setLoading(true); setError('');
    Promise.all([vacationsApi.getAll(), departmentsApi.getAll()]).then(([v, d]) => {
      setVacations(v); setDepartments(d);
    }).catch(() => setError('Не удалось загрузить график отпусков')).finally(() => setLoading(false));
  };
  useEffect(load, []);
  const organizations = [...new Map(departments.filter(d => d.organization).map(d => [d.organization!.id, d.organization!])).values()].sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  const visibleDepartments = departments.filter(d => !organizationFilter || d.organization?.id === organizationFilter);
  const rows = useMemo(() => {
    const byPerson = new Map<string, Vacation[]>();
    for (const v of vacations) {
      const department = departments.find(d => d.id === v.departmentId) || v.department;
      if ((departmentFilter && v.departmentId !== departmentFilter) || (organizationFilter && department?.organization?.id !== organizationFilter) || (statusFilter && v.status !== statusFilter)) continue;
      if (!`${v.person?.name || ''} ${v.person?.position || ''} ${department?.name || ''}`.toLocaleLowerCase('ru').includes(search.trim().toLocaleLowerCase('ru'))) continue;
      if (!vacationLanes([v], month).length) continue;
      byPerson.set(v.personId, [...(byPerson.get(v.personId) || []), v]);
    }
    return [...byPerson.values()].map(items => ({ ...items[0], department: departments.find(d => d.id === items[0].departmentId) || items[0].department, spans: vacationLanes(items, month) })).sort((a, b) => (a.person?.name || '').localeCompare(b.person?.name || '', 'ru'));
  }, [vacations, departments, month, departmentFilter, organizationFilter, statusFilter, search]);
  const selectMonth = (value: string) => { if (/^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/.test(value)) setMonth(value); };
  return <div {...contentLayout(rows.length, 'calendar')}>
    <section className="card vc-calendar">
      <div className="vc-top"><div className="vc-month"><ActionButton type="button" className="btn btn-light" aria-label="Предыдущий месяц" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft size={16} /></ActionButton><input aria-label="Месяц отпусков" type="month" min="1900-01" max="2199-12" value={month} onInput={e => selectMonth(e.currentTarget.value)} onChange={e => selectMonth(e.target.value)} /><ActionButton type="button" className="btn btn-light" aria-label="Следующий месяц" onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight size={16} /></ActionButton><ActionButton icon={<ActionCalendarDaysIcon size={18} />} type="button" className="btn btn-light" onClick={() => setMonth(currentMonth())}>Сегодня</ActionButton></div><span className="vc-count">Сотрудников: {rows.length}</span></div>
      <FilterBar title="Фильтры отпусков" activeCount={[organizationFilter, departmentFilter, statusFilter].filter(Boolean).length} onReset={() => { setSearch(''); setOrganizationFilter(''); setDepartmentFilter(''); setStatusFilter(''); }} search={<input aria-label="Поиск сотрудника" placeholder="Поиск сотрудника" value={search} onChange={e => setSearch(e.target.value)} />} trailing={<div className="actions"><TableExportButton name={`Отпуска-${month}`} disabled={loading || !!error} sheets={[{ name: "Отпуска", columns: ["Сотрудник", "Подразделение", "Начало", "Окончание", "Статус"], rows: rows.flatMap(row => row.spans.map(({ vacation: v }) => [row.person?.name, row.department?.name, v.startDate.slice(0, 10), v.endDate.slice(0, 10), v.status])) }]} /><ActionButton type="button" className="btn btn-primary" onClick={() => { setSelected(undefined); setModalOpen(true); }}><Plus size={16} /> Новый отпуск</ActionButton></div>}><select aria-label="Организация" value={organizationFilter} onChange={e => { setOrganizationFilter(e.target.value); setDepartmentFilter(''); }}><option value="">Все организации</option>{organizations.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select><select aria-label="Подразделение" value={departmentFilter} onChange={e => setDepartmentFilter(e.target.value)}><option value="">Все подразделения</option>{visibleDepartments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select><select aria-label="Статус отпуска" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}><option value="">Все статусы</option>{vacationStatuses.map(s => <option key={s}>{s}</option>)}</select></FilterBar>
      {error ? <div className="empty" role="alert">{error} <ActionButton icon={<ActionRefreshCwIcon size={18} />} type="button" className="btn btn-light" onClick={load}>Повторить</ActionButton></div> : loading ? <div className="empty">Загрузка…</div> : <>
        <div ref={scroll} className="vc-scroll" role="region" aria-label="Календарь отпусков" tabIndex={0}><table className="vc-table" style={{ width: '100%', minWidth: `calc(var(--vc-name-width, 190px) + ${days.length * 24}px)` }}><colgroup><col style={{ width: 'var(--vc-name-width, 190px)' }} />{days.map(day => <col key={day.day} style={{ width: 24 }} />)}</colgroup><thead><tr><th scope="col">Сотрудник</th>{days.map(day => <th scope="col" key={day.day} className={`${day.weekend ? 'vc-weekend' : ''} ${day.date === today ? 'vc-today' : ''}`}>{day.day}<small>{day.label}</small></th>)}</tr></thead><tbody><EmployeeTableRows items={rows} columns={days.length + 1}>{row => <tr key={row.personId}><th scope="row" className="vc-person"><EmployeeName personId={row.personId} name={row.person?.name} month={month} /><small>{row.person?.position || row.department?.name || '—'}</small></th><td colSpan={days.length} className="vc-period"><div className="vc-track" style={{ height: (Math.max(...row.spans.map(span => span.lane)) + 1) * 38 + 18 }}><div className="vc-cells" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${days.length}, 1fr)` }}>{days.map(day => <div key={day.day} className={`${day.weekend ? 'vc-weekend' : ''} ${day.date === today ? 'vc-today' : ''}`} />)}</div>{row.spans.map(span => <button type="button" key={span.vacation.id} className={`vc-bar vc-${vacationTone(span.vacation.status)}`} style={{ left: `calc(${(span.start - 1) / days.length * 100}% + 3px)`, width: `calc(${(span.end - span.start + 1) / days.length * 100}% - 6px)`, top: 9 + span.lane * 38 }} aria-label={`${row.person?.name}: ${formatDate(span.vacation.startDate)} — ${formatDate(span.vacation.endDate)}, ${span.vacation.status}`} title={`${formatDate(span.vacation.startDate)} — ${formatDate(span.vacation.endDate)} · ${span.vacation.status}`} onClick={() => { setSelected(span.vacation); setModalOpen(true); }}><span>{span.end - span.start < 3 ? `${span.start}–${span.end}` : `${formatDate(span.vacation.startDate)} — ${formatDate(span.vacation.endDate)}`}</span></button>)}</div></td></tr>}</EmployeeTableRows>{!rows.length && <tr><td colSpan={days.length + 1}><div className="vc-empty">Нет отпусков за выбранный месяц</div></td></tr>}</tbody></table></div>
        <div className="vc-footer"><div className="vc-legend">{vacationStatuses.map(status => <span key={status}><i className={`vc-${vacationTone(status)}`} />{status}</span>)}</div><TableScrollControls target={scroll} /></div>
      </>}
    </section>
    <VacationModal isOpen={modalOpen} vacation={selected} onClose={() => setModalOpen(false)} onSaved={load} />
  </div>;
}
