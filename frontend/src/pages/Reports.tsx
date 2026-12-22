import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { RollingCounter } from '../components/bencho/RollingCounter';
import { contentLayout } from '../utils/contentLayout';
import { ArrowLeft as ActionArrowLeftIcon, ArrowRight as ActionArrowRightIcon, CalendarDays as ActionCalendarDaysIcon, RefreshCw as ActionRefreshCwIcon, X as ActionXIcon } from '../icons';
import { ActionButton } from '../components/ActionButton';
import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { timesheetApi } from '../api/timesheet';
import { useAuthStore } from '../store/auth';
import { portalDate } from '../utils/analytics';
import {
  buildAttendanceReport,
  matchesReportMetric,
  reportGroupKey,
  type ReportMetric,
} from '../utils/reportAttendance';
import { TableExportButton } from '../components/TableExportButton';
import { DialogShell } from '../components/DialogShell';
import { EmployeeName } from '../components/EmployeeDirectory';
import { AlertCircle, ArrowRight, RefreshCw, SlidersHorizontal, Users } from '../icons';
import type { AttendanceDay } from '../types/attendance';
import type { ExportSheet } from '../utils/tableExport';
import { formatDate } from '../utils/format';
import '../styles/reports.css';
import '../styles/spending-dashboard.css';
import '../styles/analytics-pages.css';

const labels: Record<ReportMetric, string> = {
  all: 'Все дни с проходами',
  people: 'Сотрудники с проходами',
  late: 'Дни с опозданием',
  early: 'Дни с ранним уходом',
  unclosed: 'Незакрытые дни',
};
const num = (n: number) => n.toLocaleString('ru-RU');
const clock = (v: string | null) => v?.slice(0, 5) || '—';
const rate = (v: number | null) =>
  v === null ? '—' : `${v.toLocaleString('ru-RU')}%`;

export function ReportsPage() {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const userId = useAuthStore((s) => s.user?.id);
  const [month, setMonth] = useState(() => portalDate().slice(0, 7));
  const [organization, setOrganization] = useState(''),
    [department, setDepartment] = useState(''),
    [person, setPerson] = useState('');
  const [metric, setMetric] = useState<ReportMetric>('all'),
    [group, setGroup] = useState(''),
    [date, setDate] = useState(''),
    [page, setPage] = useState(0);
  const [selected, setSelected] = useState<AttendanceDay | null>(null);
  const detailsRef = useRef<HTMLElement>(null);
  const report = useQuery({
    queryKey: ['attendance-analytics', userId, month],
    queryFn: () =>
      timesheetApi.getAttendanceReport({
        year: Number(month.slice(0, 4)),
        month: Number(month.slice(5, 7)),
      }),
  });
  const source = useQuery({
    queryKey: ['timesheet-source', userId],
    queryFn: timesheetApi.getDataStatus,
  });
  const today = portalDate();
  const options = useMemo(() => {
    const days = report.data?.days || [];
    return {
      organizations: [
        ...new Map(
          days.map((d) => [
            d.organizationId || d.organizationName,
            d.organizationName || 'Без организации',
          ]),
        ).entries(),
      ],
      departments: [
        ...new Map(
          days
            .filter(
              (d) =>
                !organization ||
                (d.organizationId || d.organizationName) === organization,
            )
            .map((d) => [
              reportGroupKey(d),
              d.departmentName || 'Без подразделения',
            ]),
        ).entries(),
      ],
      people: [
        ...new Map(
          days
            .filter(
              (d) =>
                (!organization ||
                  (d.organizationId || d.organizationName) === organization) &&
                (!department || reportGroupKey(d) === department),
            )
            .map((d) => [d.personId, d.personName]),
        ).entries(),
      ].sort((a, b) => a[1].localeCompare(b[1], 'ru')),
    };
  }, [report.data, organization, department]);
  const summary = useMemo(
    () =>
      buildAttendanceReport(
        (report.data?.days || []).filter(
          (d) =>
            (!organization ||
              (d.organizationId || d.organizationName) === organization) &&
            (!department || reportGroupKey(d) === department) &&
            (!person || d.personId === person),
        ),
        month,
        today,
        source.data?.latestDate,
      ),
    [report.data, month, today, source.data, organization, department, person],
  );
  const rows = summary.days
    .filter(
      (d) =>
        matchesReportMetric(d, metric) &&
        (!group || reportGroupKey(d) === group) &&
        (!date || d.date === date),
    )
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        a.personName.localeCompare(b.personName, 'ru'),
    );
  const pages = Math.max(1, Math.ceil(rows.length / 20)),
    currentPage = Math.min(page, pages - 1);
  const usable = !report.isPending && !report.isError,
    refreshing = report.isFetching || source.isFetching;
  const maxTrend = Math.max(
    1,
    ...summary.trend.flatMap((d) => [d.late, d.early]),
  );
  const resetDetail = () => {
    setMetric('all');
    setGroup('');
    setDate('');
    setPage(0);
  };
  const selectMonth = (value: string) => {
    if (value === month || !/^(20\d{2}|2100)-(0[1-9]|1[0-2])$/.test(value)) return;
    setMonth(value);
    setOrganization('');
    setDepartment('');
    setPerson('');
    resetDetail();
  };
  const openDetail = (m: ReportMetric, g = '', day = '') => {
    setMetric(m);
    setGroup(g);
    setDate(day);
    setPage(0);
    requestAnimationFrame(() => {
      detailsRef.current?.scrollIntoView({
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'instant'
          : 'smooth',
        block: 'start',
      });
      detailsRef.current?.focus({ preventScroll: true });
    });
  };
  const refresh = () => {
    void report.refetch();
    void source.refetch();
  };
  const sheets = (): ExportSheet[] => {
    const exportSummary = buildAttendanceReport(rows, month, today, source.data?.latestDate);
    const exportContext = `Период: ${month} · ${labels[metric]} · ${options.organizations.find(([k]) => k === organization)?.[1] || 'Все организации'} · ${summary.groups.find(r => r.key === (group || department))?.name || 'Все подразделения'}${date ? ` · Дата: ${date}` : ''}`;
    const employees = [...new Map(rows.map(d => [d.personId, d.personName])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'ru'));
    return [
      {
        name: 'Выбранные дни',
        description: exportContext,
        freezeColumns: 2,
        columns: [
          'Дата',
          'Сотрудник',
          'Организация',
          'Подразделение',
          'Вход',
          'Выход',
          'Опоздание, мин',
          'Ранний уход, мин',
          'Проходы',
        ],
        rows: rows.map((d) => [
          d.date,
          d.personName,
          d.organizationName,
          d.departmentName,
          d.firstEntry,
          d.lastExit,
          d.isWorking && d.firstEntry ? d.lateMin : null,
          d.isWorking && d.status === 'complete' && d.lastExit
            ? d.earlyLeaveMin
            : null,
          d.status === 'complete' ? 'Полные' : 'Неполные',
        ]),
      },
      {
        name: 'По сотрудникам', description: exportContext, freezeColumns: 1,
        columns: ['Сотрудник', 'Организация', 'Подразделение', 'Дней с проходами', 'Опозданий', 'Опоздание, мин', 'Ранних уходов', 'Ранний уход, мин', 'Незакрытых дней'],
        rows: employees.map(([id, name]) => {
          const days = rows.filter(d => d.personId === id);
          const employee = buildAttendanceReport(days, month, today, source.data?.latestDate);
          return [name, days[0].organizationName, days[0].departmentName, employee.days.length, employee.late.length, employee.lateMinutes, employee.early.length, employee.earlyMinutes, employee.unclosed.length];
        }),
      },
      {
        name: 'Подразделения',
        description: exportContext,
        columns: [
          'Организация',
          'Подразделение',
          'Сотрудников',
          'Дней с проходами',
          'Опозданий',
          'База опозданий, дней',
          'Опозданий, %',
          'Ранних уходов',
          'База ранних уходов, дней',
          'Ранних уходов, %',
          'Незакрытых дней',
        ],
        rows: exportSummary.groups.map((r) => [
          r.organization,
          r.name,
          r.employees,
          r.days,
          r.late,
          r.lateBase,
          r.lateRate,
          r.early,
          r.earlyBase,
          r.earlyRate,
          r.unclosed,
        ]),
      },
      {
        name: 'По дням',
        description: `${exportContext} · Пусто — нет проходов в выборке или дата не участвует в расчёте.`,
        columns: ['Дата', 'Дней с проходами', 'Опозданий', 'Ранних уходов'],
        rows: exportSummary.trend.map((d) => [
          d.date,
          d.loaded ? d.days : null,
          d.loaded ? d.late : null,
          d.loaded ? d.early : null,
        ]),
      },
      {
        name: 'Условия',
        columns: ['Параметр', 'Значение'],
        rows: [
          ['Месяц', month],
          [
            'Данные источника по',
            source.data?.latestDate?.slice(0, 10) || 'Неизвестно',
          ],
          ['Расчёт по', summary.through],
          [
            'Организация',
            options.organizations.find(([k]) => k === organization)?.[1] ||
              'Все доступные',
          ],
          [
            'Подразделение',
            options.departments.find(([k]) => k === department)?.[1] ||
              'Все доступные',
          ],
          [
            'Сотрудник',
            options.people.find(([k]) => k === person)?.[1] || 'Все доступные',
          ],
          ['Детализация', labels[metric]],
          [
            'Подразделение детализации',
            summary.groups.find((r) => r.key === group)?.name || 'Все',
          ],
          ['Дата детализации', date || 'Все'],
          [
            'Правило',
            'Только дни с журналом проходов; текущий и будущие дни исключены. Отсутствие проходов не подтверждает неявку.',
          ],
        ],
      },
    ];
  };
  return (
    <div className="reports-page analytics-workspace" {...contentLayout(summary.days.length, 'dashboard')}>
      <div className="expense-heading page-controls">
        <div>
          
          <p>{new Date(`${month}-01T12:00:00`).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })} · по журналу проходов</p>
        </div>
        <div className="actions">
          <button type="button" className={`expense-filter-button${organization || department || person ? ' is-active' : ''}`} onClick={() => setFiltersOpen(true)}><SlidersHorizontal size={15} />Фильтры{(organization || department || person) && <span>{[organization, department, person].filter(Boolean).length}</span>}</button>
          <TableExportButton
            name={`Посещаемость-${month}`}
            sheets={sheets}
            disabled={!usable || !summary.days.length || refreshing}
          />
          <ActionButton
            className="btn btn-light"
            disabled={refreshing}
            onClick={refresh}
          >
            <RefreshCw size={16} />
            {refreshing ? 'Обновляем…' : 'Обновить'}
          </ActionButton>
        </div>
      </div>
      {filtersOpen && <DialogShell isOpen onClose={() => setFiltersOpen(false)} title="Фильтры посещаемости" className="modal expense-dialog filter-dialog"><section className="modal-body reports-filters" aria-label="Фильтры аналитики">
        <label>
          Месяц
          <input
            aria-label="Месяц аналитики"
            type="month"
            min="2000-01"
            max="2100-12"
            value={month}
            onInput={(e) => selectMonth(e.currentTarget.value)}
            onChange={(e) => selectMonth(e.currentTarget.value)}
          />
        </label>
        <label>
          Организация
          <select
            value={organization}
            disabled={!usable}
            onChange={(e) => {
              setOrganization(e.target.value);
              setDepartment('');
              setPerson('');
              resetDetail();
            }}
          >
            <option value="">Все доступные</option>
            {options.organizations.map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          Подразделение
          <select
            value={department}
            disabled={!usable}
            onChange={(e) => {
              setDepartment(e.target.value);
              setPerson('');
              resetDetail();
            }}
          >
            <option value="">Все доступные</option>
            {options.departments.map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          Сотрудник
          <select
            value={person}
            disabled={!usable}
            onChange={(e) => {
              setPerson(e.target.value);
              resetDetail();
            }}
          >
            <option value="">Все сотрудники</option>
            {options.people.map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {(organization || department || person) && (
          <button
            className="link"
            onClick={() => {
              setOrganization('');
              setDepartment('');
              setPerson('');
              resetDetail();
            }}
          >
            Сбросить фильтры
          </button>
        )}
      </section><div className="modal-foot"><button type="button" className="btn btn-primary" onClick={() => setFiltersOpen(false)}>Готово</button></div></DialogShell>}
      <div
        className={`reports-source${source.data?.latestDate && source.data.latestDate.slice(0, 10) < summary.expectedThrough ? ' reports-source-stale' : ''}`}
        role="status"
      >
        <AlertCircle size={17} />
        <div>
          {source.isPending ? (
            'Проверяем свежесть источника…'
          ) : source.isError ? (
            <>
              Свежесть источника неизвестна.{' '}
              <button className="link" onClick={() => void source.refetch()}>
                Повторить
              </button>
            </>
          ) : source.data?.latestDate ? (
            <>
              Данные источника по <b>{formatDate(source.data.latestDate)}</b>
            </>
          ) : summary.lastObservedDay ? (
            'Дата синхронизации источника неизвестна.'
          ) : (
            'В источнике пока нет записей.'
          )}
          {usable && summary.lastObservedDay && (
            <span>
              Последние проходы в выборке: {formatDate(summary.lastObservedDay)}
            </span>
          )}
        </div>
      </div>
      {report.isError ? (
        <div className="card dashboard-empty" role="alert">
          <b>Посещаемость не загрузилась</b>
          <p>Показатели временно недоступны.</p>
          <ActionButton icon={<ActionRefreshCwIcon size={18} />} className="btn btn-light" onClick={refresh}>
            Повторить
          </ActionButton>
        </div>
      ) : report.isPending ? (
        <LoadingSkeleton variant="cards" rows={4} label="Загрузка посещаемости" />
      ) : !summary.days.length ? (
        <div className="card dashboard-empty">
          <Users size={28} />
          <b>Нет проходов за выбранный период</b>
          <Link className="btn btn-light" to="/timesheet">
            Открыть табель
          </Link>
        </div>
      ) : (
        <>
          <div className="attendance-overview"><div className="reports-stats">
            {(
              [
                {
                  key: 'people',
                  value: summary.employeeCount,
                  hint: `${num(summary.days.length)} записей сотрудник–день`,
                },
                {
                  key: 'late',
                  value: summary.late.length,
                  hint: `${num(summary.lateMinutes)} минут суммарно`,
                },
                {
                  key: 'early',
                  value: summary.early.length,
                  hint: `${num(summary.earlyMinutes)} минут суммарно`,
                },
                {
                  key: 'unclosed',
                  value: summary.unclosed.length,
                  hint: 'Неполные проходы',
                },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                className={`personal-card reports-stat${metric === item.key ? ' selected' : ''}`}
                onClick={() => openDetail(item.key)}
                aria-pressed={metric === item.key}
                aria-label={`${labels[item.key]}: ${item.value}. Открыть детали`}
              >
                <span>{labels[item.key]}</span>
                <strong><RollingCounter value={item.value} /></strong>
                <small>
                  {item.hint}
                  <ArrowRight size={14} />
                </small>
              </button>
            ))}
          </div>
          <section className="personal-card reports-trend">
            <div className="card-head">
              <div>
                <h3>Отклонения по дням</h3>
              </div>
              <div className="reports-legend">
                <span>
                  <i className="reports-late" />
                  Опоздания
                </span>
                <span>
                  <i className="reports-early" />
                  Ранние уходы
                </span>
                <span>
                  <i className="reports-missing" />
                  Нет проходов
                </span>
              </div>
            </div>
            {summary.trend.some(day => day.late || day.early) ? <div
              className="reports-chart-scroll"
              tabIndex={0}
              role="region"
              aria-label="График отклонений, прокручивается по горизонтали"
            >
              <div className="reports-chart">
                <div className="reports-axis" aria-hidden="true">
                  <span>{maxTrend}</span>
                  {maxTrend > 1 && maxTrend % 2 === 0 && <span>{maxTrend / 2}</span>}
                  <span>0</span>
                </div>
                {summary.trend.map((d) => (
                  <button
                    key={d.date}
                    className={`reports-chart-day${!d.loaded ? ' no-data' : ''}${date === d.date ? ' selected' : ''}`}
                    disabled={!d.loaded}
                    onClick={() => openDetail('all', '', d.date)}
                    aria-label={`${formatDate(d.date)}: ${d.loaded ? `${d.late} опозданий, ${d.early} ранних уходов` : 'нет проходов'}`}
                    title={`${formatDate(d.date)} · ${d.loaded ? `Опоздания: ${d.late}; ранние уходы: ${d.early}` : d.finished ? 'Нет проходов в выборке' : 'Дата не участвует в расчётах'}`}
                  >
                    <span className="reports-bars" aria-hidden="true">
                      {d.loaded ? (
                        <>
                          <i
                            className="reports-late"
                            style={{ height: `${(d.late / maxTrend) * 100}%` }}
                          />
                          <i
                            className="reports-early"
                            style={{ height: `${(d.early / maxTrend) * 100}%` }}
                          />
                        </>
                      ) : (
                        <i className="reports-gap">—</i>
                      )}
                    </span>
                    <span>{Number(d.date.slice(8))}</span>
                  </button>
                ))}
              </div>
            </div> : <p className="ledger-no-entries">За дни с проходами опозданий и ранних уходов нет.</p>}
          </section></div>
          <section className="personal-card analytics-register">
            <div className="card-head">
              <div>
                <h3>По подразделениям</h3>
              </div>
              <span className="muted">
                {summary.groups.length} подразделений
              </span>
            </div>
            <div
              className="table-wrap reports-table"
              tabIndex={0}
              role="region"
              aria-label="Показатели подразделений"
            >
              <table>
                <thead>
                  <tr>
                    <th>Подразделение</th>
                    <th>Сотрудников</th>
                    <th>Дней с проходами</th>
                    <th>Опоздания</th>
                    <th>Ранние уходы</th>
                    <th>Незакрытые</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.groups.map((r) => (
                    <tr key={r.key}>
                      <td>
                        <button
                          className="link"
                          onClick={() => openDetail('all', r.key)}
                        >
                          {r.name}
                        </button>
                        <small>{r.organization}</small>
                      </td>
                      <td>{num(r.employees)}</td>
                      <td>{num(r.days)}</td>
                      <td>
                        {num(r.late)}
                        <small>
                          {rate(r.lateRate)} от {num(r.lateBase)} дней
                        </small>
                      </td>
                      <td>
                        {num(r.early)}
                        <small>
                          {rate(r.earlyRate)} от {num(r.earlyBase)} дней
                        </small>
                      </td>
                      <td>{num(r.unclosed)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section
            className="personal-card analytics-register reports-details"
            ref={detailsRef}
            tabIndex={-1}
          >
            <div className="card-head">
              <div>
                <h3>{labels[metric]}</h3>
                <p>
                  {[
                    summary.groups.find((r) => r.key === group)?.name,
                    date ? formatDate(date) : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Исходные дни выбранного периода'}{' '}
                  · {num(rows.length)} записей
                </p>
              </div>
              {(metric !== 'all' || group || date) && (
                <ActionButton icon={<ActionCalendarDaysIcon size={18} />} className="btn btn-light" onClick={resetDetail}>
                  Все дни
                </ActionButton>
              )}
            </div>
            {rows.length ? <div
              className="table-wrap reports-table"
              tabIndex={0}
              role="region"
              aria-label="Дни сотрудников"
            >
              <table>
                <thead>
                  <tr>
                    <th>Сотрудник / дата</th>
                    <th>Подразделение</th>
                    <th>Вход → выход</th>
                    <th>Опоздание, мин</th>
                    <th>Ранний уход, мин</th>
                    <th>Проходы</th>
                  </tr>
                </thead>
                <tbody>
                  {rows
                    .slice(currentPage * 20, currentPage * 20 + 20)
                    .map((d) => (
                      <tr key={`${d.personId}/${d.date}`}>
                        <td>
                          <EmployeeName
                            personId={d.personId}
                            name={d.personName}
                          />
                          <small>{formatDate(d.date)}</small>
                        </td>
                        <td>{d.departmentName}</td>
                        <td>
                          {clock(d.firstEntry)} → {clock(d.lastExit)}
                        </td>
                        <td>
                          {d.isWorking && d.firstEntry
                            ? (d.lateMin ?? '—')
                            : '—'}
                        </td>
                        <td>
                          {d.isWorking && d.status === 'complete' && d.lastExit
                            ? (d.earlyLeaveMin ?? '—')
                            : '—'}
                        </td>
                        <td>
                          <button
                            className="link"
                            onClick={() => setSelected(d)}
                          >
                            {d.status === 'complete'
                              ? 'Открыть журнал'
                              : 'Неполные · открыть'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  
                </tbody>
              </table>
            </div> : <p className="ledger-no-entries">По выбранному показателю записей нет.</p>}
            {rows.length > 20 && (
              <div className="reports-pagination">
                <span>
                  {currentPage * 20 + 1}–
                  {Math.min((currentPage + 1) * 20, rows.length)} из{' '}
                  {num(rows.length)}
                </span>
                <div className="actions">
                  <ActionButton icon={<ActionArrowLeftIcon size={18} />}
                    className="btn btn-light"
                    disabled={!currentPage}
                    onClick={() => setPage(currentPage - 1)}
                  >
                    Назад
                  </ActionButton>
                  <ActionButton icon={<ActionArrowRightIcon size={18} />}
                    className="btn btn-light"
                    disabled={currentPage + 1 >= pages}
                    onClick={() => setPage(currentPage + 1)}
                  >
                    Далее
                  </ActionButton>
                </div>
              </div>
            )}
          </section>
        </>
      )}
      <DialogShell
        isOpen={!!selected}
        onClose={() => setSelected(null)}
        title={`Проходы · ${selected?.personName || ''}`}
        className="reports-day-dialog"
      >
        {selected && (
          <>
            <div className="modal-body">
              <p>
                {formatDate(selected.date)} · {selected.departmentName}
              </p>
              <p className="muted">
                {selected.status === 'complete'
                  ? 'Полные проходы'
                  : 'Неполные проходы'}
                {!selected.isWorking && ' · Выходной / праздник'}
              </p>
              {selected.flags.length > 0 && (
                <ul>
                  {selected.flags.map((f) => (
                    <li key={f.code}>{f.label}</li>
                  ))}
                </ul>
              )}
              <ol className="reports-events">
                {selected.events.map((event, i) => (
                  <li key={`${event.time}/${i}`}>
                    <b>{event.time}</b>
                    <span>
                      {event.direction === 'entry'
                        ? 'Вход'
                        : event.direction === 'exit'
                          ? 'Выход'
                          : 'Направление не передано'}
                    </span>
                    <small>{event.device}</small>
                  </li>
                ))}
              </ol>
            </div>
            <div className="modal-foot">
              <ActionButton icon={<ActionXIcon size={18} />}
                className="btn btn-light"
                onClick={() => setSelected(null)}
              >
                Закрыть
              </ActionButton>
            </div>
          </>
        )}
      </DialogShell>
    </div>
  );
}
