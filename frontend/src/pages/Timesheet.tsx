import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { PillGlide } from '../components/PillGlide';
import { SearchExpand } from "../components/SearchExpand";
import { PageToolbar } from '../components/PageToolbar';
import { ActionButton } from '../components/ActionButton';
import { TableScrollControls } from '../components/TableScrollControls';
import { filterAttendanceDays, type AttendanceFilter } from '../utils/attendance';
import { DropdownMenu } from '../components/DropdownMenu';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { timesheetViews } from '../router/sections';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../store/auth';
import { Settings, Download, Printer, Upload, Info, ChevronLeft, ChevronRight } from '../icons';
import { hikcentralApi, type HikCentralConfig } from '../api/hikcentral';
import { filterTimesheet } from '../utils/timesheet';
import { peopleApi } from '../api/people';
import { organizationsApi } from '../api/organizations';
import { departmentsApi } from '../api/departments';
import { timesheetApi } from '../api/timesheet';
import { TimesheetRecordModal } from '../components/TimesheetRecordModal';
import { TimesheetMassFillModal } from '../components/TimesheetMassFillModal';
import { TimesheetSkudModal } from '../components/TimesheetSkudModal';
import { TimesheetMarkGrid } from '../components/TimesheetMarkGrid';
import { TimesheetAttendanceReport } from '../components/TimesheetAttendanceReport';
import { formatDate } from '../utils/format';
import { parseTimesheetRecord } from '../utils/timesheetRecord';
import { EmployeeName, EmployeeOptions, EmployeeTableRows } from '../components/EmployeeDirectory';
import type { Person, TimesheetRecord, TimesheetSummary, Organization, Department } from '../types';
import { LiveSkudEvents } from '../components/LiveSkudEvents';
import { exportCsv, exportExcel, type ExportSheet } from '../utils/tableExport';
import { timesheetSheets } from '../utils/timesheetExport';
import { attendanceSheets } from '../utils/attendanceExport';

const MONTHS = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function formatDateInput(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const TIMESHEET_SAMPLE_CSV = `ФИО;Дата;Приход;Уход;Перерыв
Асхат Нурланов;03.08.2026;08:00;17:00;60
Динара Смагулова;03.08.2026;09:00;18:00;60
Марат Есенбаев;03.08.2026;07:00;16:00;60`;

export function TimesheetPage() {
  const workspace = useRef<HTMLDivElement>(null);
  const scrollPositions = useRef<Record<string, { top: number; left: number }>>({});
  const detailScroll = useRef<HTMLDivElement>(null);
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [organizationId, setOrganizationId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [personId, setPersonId] = useState('');
  const [search, setSearch] = useState('');
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [detailPage, setDetailPage] = useState(0);

  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [records, setRecords] = useState<TimesheetRecord[]>([]);
  const [summary, setSummary] = useState<TimesheetSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attendanceFilter, setAttendanceFilter] = useState<AttendanceFilter>('all');
  const [params, setParams] = useSearchParams();
  const viewMode = timesheetViews.find(view => view.key === params.get('view'))?.key ?? 'daily';
  const [visitedDetail, setVisitedDetail] = useState(viewMode === 'detail');
  const userId = useAuthStore(state => state.user?.id);
  const userRole = useAuthStore(state => state.user?.role);
  const canReadSkudConfig = ['ADMIN', 'DIRECTOR', 'DEPUTY', 'HR'].includes(userRole || '');
  const cache = useQueryClient();
  const attendanceQuery = useQuery({
    queryKey: ['timesheet-attendance', userId, year, month, organizationId, departmentId, personId],
    queryFn: () => timesheetApi.getAttendanceReport({ year, month, organizationId: organizationId || undefined, departmentId: departmentId || undefined, personId: personId || undefined }),
    enabled: viewMode === 'breaks', staleTime: 30_000,
  });
  const attendanceReport = attendanceQuery.data || null;
  const switchView = (next: typeof viewMode) => {
    const table = workspace.current?.querySelector<HTMLDivElement>('.ts-view-pane:not([hidden]) [role="region"]');
    if (table) scrollPositions.current[viewMode] = {top: table.scrollTop, left: table.scrollLeft};
    if (next === viewMode) return;
    setParams(previous => {
      const params = new URLSearchParams(previous);
      if (next === 'daily') params.delete('view');
      else params.set('view', next);
      return params;
    });
  };
  useEffect(() => { if (viewMode === 'detail') setVisitedDetail(true); }, [viewMode]);
  useLayoutEffect(() => {
    const table = workspace.current?.querySelector<HTMLDivElement>('.ts-view-pane:not([hidden]) [role="region"]');
    const position = scrollPositions.current[viewMode];
    if (table && position) { table.scrollTop = position.top; table.scrollLeft = position.left; }
  }, [viewMode]);

  const [arrivalOpen, setArrivalOpen] = useState(false);
  const [departureOpen, setDepartureOpen] = useState(false);
  const [breakOpen, setBreakOpen] = useState(false);
  const [massFillOpen, setMassFillOpen] = useState(false);
  const [skudOpen, setSkudOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [config, setConfig] = useState<HikCentralConfig | null>(null);
  const [dataStatus, setDataStatus] = useState<{latestDate: string | null; updatedAt: string | null; count: number} | null>(null);
  const requestVersion = useRef(0);

  const csvInputRef = useRef<HTMLInputElement>(null);

  const start = formatDateInput(year, month, 1);
  const end = formatDateInput(year, month, daysInMonth(year, month));

  const load = async () => {
    const version = ++requestVersion.current;
    setLoading(true);
    setError('');
    try {
      const [organizationsData, departmentsData, peopleData, recordsData, summaryData] = await Promise.all([
        organizationsApi.getAll(),
        departmentsApi.getAll(),
        peopleApi.getAll(),
        timesheetApi.getRecords({ personId: personId || undefined, start, end }),
        timesheetApi.getSummary({
          year,
          month,
          organizationId: organizationId || undefined,
          departmentId: departmentId || undefined,
        }),
      ]);
      if (version !== requestVersion.current) return;
      setOrganizations(organizationsData);
      setDepartments(departmentsData);
      setPeople(peopleData);
      setRecords(recordsData);
      setSummary(summaryData);
      setLoading(false);
      const [connection, status] = await Promise.allSettled([canReadSkudConfig ? hikcentralApi.getConfig() : Promise.resolve(null), timesheetApi.getDataStatus()]);
      if (version !== requestVersion.current) return;
      if (connection.status === 'fulfilled') setConfig(connection.value);
      if (status.status === 'fulfilled') setDataStatus(status.value);
    } catch (err: any) {
      if (version === requestVersion.current) setError(err.response?.data?.message || 'Ошибка загрузки табеля');
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- A request sequence counter, not a DOM reference.
    return () => { requestVersion.current++; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, month, organizationId, departmentId, personId]);

  const reload = () => {
    for (const prefix of ['timesheet-attendance', 'attendance-analytics', 'employee-attendance', 'employee-records']) void cache.invalidateQueries({ queryKey: [prefix] });
    return load();
  };

  const filteredDepartments = useMemo(() => {
    if (!organizationId) return departments;
    return departments.filter((d) => d.organizationId === organizationId);
  }, [departments, organizationId]);

  const filteredPeople = useMemo(() => {
    return people.filter((p) => {
      if (organizationId && p.department?.organizationId !== organizationId) return false;
      if (departmentId && p.departmentId !== departmentId) return false;
      return true;
    });
  }, [people, organizationId, departmentId]);

  const parsedRows = useMemo(() => {
    const personMap = new Map(people.map((p) => [p.id, p]));
    return records.map((r) => ({
      ...parseTimesheetRecord(r),
      person: personMap.get(r.personId),
    }));
  }, [records, people]);

  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return parsedRows.filter((row) => {
      if (organizationId && row.person?.department?.organizationId !== organizationId) return false;
      if (departmentId && row.person?.departmentId !== departmentId) return false;
      if (personId && row.personId !== personId) return false;
      if (!term) return true;
      const text = `${row.person?.name || ''} ${row.person?.position || ''}`.toLowerCase();
      return text.includes(term);
    });
  }, [parsedRows, organizationId, departmentId, personId, search]);

  const displaySummary = useMemo(() => filterTimesheet(summary?.organizations || [], search, personId), [summary, search, personId]);
  const detailPageCount = Math.max(1, Math.ceil(filteredRows.length / 50));
  const currentDetailPage = Math.min(detailPage, detailPageCount - 1);
  const visibleDetailRows = filteredRows.slice(currentDetailPage * 50, currentDetailPage * 50 + 50);
  useEffect(() => { setDetailPage(0); }, [year, month, organizationId, departmentId, personId, search]);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadSample = () => {
    const blob = new Blob([TIMESHEET_SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'timesheet-sample.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await timesheetApi.importCsv(file);
      reload();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Ошибка импорта CSV');
    } finally {
      if (csvInputRef.current) csvInputRef.current.value = '';
      setDropdownOpen(false);
    }
  };

  const exportSheets = (): ExportSheet[] => {
    const description = [`Период: ${start} — ${end}`, organizations.find(o => o.id === organizationId)?.name, departments.find(d => d.id === departmentId)?.name, people.find(p => p.id === personId)?.name, search.trim() && `Поиск: ${search.trim()}`].filter(Boolean).join(' · ');
    if (viewMode === 'daily') {
      return timesheetSheets(displaySummary, records, year, month, description);
    }
    if (viewMode === 'breaks' && attendanceReport) return attendanceSheets(filterAttendanceDays(attendanceReport.days, search, attendanceFilter), `${description} · Фильтр посещаемости: ${attendanceFilter}`);
    return [{ name: 'Детальный табель', description, freezeColumns: 1, columns: ['Сотрудник', 'Организация', 'Подразделение', 'Дата', 'Приход', 'Уход', 'Перерывы', 'Зачтено, ч', 'Примечание'], rows: filteredRows.map(row => [row.person?.name || row.personId, row.person?.department?.organization?.name, row.person?.department?.name, row.date, row.arrival, row.departure, row.breaks.map(interval => interval.start + '–' + interval.end).join('; '), row.hours, row.note]) }];
  };
  const handleCsv = () => exportCsv(exportSheets()[0], 'Табель-' + year + '-' + String(month).padStart(2, '0'));
  const handleExcel = async () => {
    if (exporting) return;
    setExporting(true);
    setExportError('');
    try { await exportExcel(exportSheets(), 'Табель-' + year + '-' + String(month).padStart(2, '0')); }
    catch { setExportError('Не удалось сформировать Excel. Повторите попытку.'); }
    finally { setExporting(false); }
  };

  const sourceLabel = (config ? config.mockMode ? 'СКУД: демо-режим' : config.enabled ? 'СКУД: синхронизация включена' : 'СКУД: синхронизация отключена' : 'СКУД: данные проходов') + (dataStatus?.latestDate ? ' · Последние проходы: ' + formatDate(dataStatus.latestDate) : '');

  return (
    <div ref={workspace} className="timesheet-page" data-table-workspace="Табель">

      <input ref={csvInputRef} type="file" accept=".csv,.txt" hidden onChange={handleCsvImport} />
      <button type="button" hidden={viewMode === 'live'} className="ts-mobile-filters-toggle" aria-expanded={filtersExpanded} aria-controls="timesheet-filters" onClick={() => setFiltersExpanded(value => !value)}>
        {filtersExpanded ? 'Свернуть фильтры' : 'Фильтры'}{[organizationId, departmentId, personId].filter(Boolean).length > 0 && ` · ${[organizationId, departmentId, personId].filter(Boolean).length}`}
      </button>
      <section id="timesheet-filters" hidden={viewMode === "live"} className={`ts-filters${filtersExpanded ? ' is-expanded' : ''}`} aria-label="Фильтры табеля">
        <label>Месяц<select aria-label="Месяц" value={month} onChange={e => setMonth(Number(e.target.value))}>{MONTHS.map((name,i) => <option key={name} value={i+1}>{name}</option>)}</select></label>
        <label>Год<select aria-label="Год" value={year} onChange={e => setYear(Number(e.target.value))}>{[now.getFullYear()-1,now.getFullYear(),now.getFullYear()+1].map(y => <option key={y}>{y}</option>)}</select></label>
        <label>Организация<select aria-label="Организация" value={organizationId} onChange={e => {setOrganizationId(e.target.value);setDepartmentId('');setPersonId('');}}><option value="">Все организации</option>{organizations.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
        <label>Подразделение<select aria-label="Подразделение" value={departmentId} onChange={e => {setDepartmentId(e.target.value);setPersonId('');}}><option value="">Все подразделения</option>{filteredDepartments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label>Сотрудник<select aria-label="Сотрудник" value={personId} onChange={e => setPersonId(e.target.value)}><option value="">Все сотрудники</option><EmployeeOptions people={filteredPeople} /></select></label>
      </section>
      <div className="ts-source-status" role="status">
        {!loading && records.length === 0 && <span>За {MONTHS[month - 1].toLowerCase()} {year} проходов нет.
          {dataStatus?.latestDate && !dataStatus.latestDate.startsWith(year + '-' + String(month).padStart(2,'0')) && <button type="button" className="ts-link" onClick={() => {setYear(Number(dataStatus.latestDate!.slice(0,4)));setMonth(Number(dataStatus.latestDate!.slice(5,7)));}}>Открыть последний период с данными</button>}
        </span>}
      </div>

      <div className="card timesheet-table-card">
        <PageToolbar actions={<div className="ts-table-tools" data-table-tools>
            <span className="ts-source-indicator" tabIndex={0} role="img" aria-label={sourceLabel} title={sourceLabel}><Info size={16} /></span>
            <div className="ts-page-actions">
              <ActionButton type="button" className="btn btn-primary" onClick={() => setSkudOpen(true)}><Upload size={16} />Загрузить из СКУД</ActionButton>
              <DropdownMenu open={dropdownOpen} onOpenChange={setDropdownOpen} label="Действия">
                <button type="button" className="dropdown-item" disabled={loading || exporting || !!error || viewMode === "live" || (viewMode === "breaks" && (!attendanceReport || attendanceQuery.isFetching || attendanceQuery.isError))} onClick={() => { void handleExcel(); setDropdownOpen(false); }}><Download size={16} />{exporting ? 'Формирование…' : 'Экспорт Excel (.xlsx)'}</button>
                <button type="button" className="dropdown-item" disabled={loading || exporting || !!error || viewMode === "live" || (viewMode === "breaks" && (!attendanceReport || attendanceQuery.isFetching || attendanceQuery.isError))} onClick={() => { handleCsv(); setDropdownOpen(false); }}><Download size={16} />Экспорт CSV</button>
                <button type="button" className="dropdown-item" onClick={() => { handlePrint(); setDropdownOpen(false); }}><Printer size={16} />Печать</button>
                <button type="button" className="dropdown-item" onClick={() => { setMassFillOpen(true); setDropdownOpen(false); }}>Заполнить месяц</button>
                <button type="button" className="dropdown-item" onClick={() => { setArrivalOpen(true); setDropdownOpen(false); }}>Отметить приход</button>
                <button type="button" className="dropdown-item" onClick={() => { setDepartureOpen(true); setDropdownOpen(false); }}>Отметить уход</button>
                <button type="button" className="dropdown-item" onClick={() => { setBreakOpen(true); setDropdownOpen(false); }}>Отметить перерыв</button>
                <button type="button" className="dropdown-item" onClick={() => { csvInputRef.current?.click(); setDropdownOpen(false); }}><Upload size={16} />Импорт CSV</button>
                <button type="button" className="dropdown-item" onClick={() => { handleDownloadSample(); setDropdownOpen(false); }}>Шаблон CSV</button>
                <a className="dropdown-item" href="/timesheet-settings"><Settings size={16} />Настройки табеля</a>
              </DropdownMenu>
            </div>
          </div>}><PillGlide className="timesheet-tabs" role="group" aria-label="Представления табеля">
          {timesheetViews.map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={viewMode === tab.key ? 'active' : ''}
              aria-pressed={viewMode === tab.key}
              onClick={() => switchView(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </PillGlide></PageToolbar>

        <div className="table-toolbar">
          <SearchExpand
            hidden={viewMode === "live"}
            className="search-input"
            aria-label="Поиск сотрудников"
            placeholder="Найти сотрудника"
            value={search}
            onValueChange={setSearch}
          />
        </div>

        {(error || exportError) && (
          <div
            className="notice"
            style={{
              margin: '16px 18px',
              background: 'var(--danger-soft)',
              color: 'var(--danger)',
            }}
          >
            {error || exportError}
          </div>
        )}

        {loading ? (
          <LoadingSkeleton variant="table" />
        ) : <>{viewMode === 'live' && <div className="ts-view-pane"><LiveSkudEvents /></div>}<div className="ts-view-pane" hidden={viewMode !== 'daily'}>
          <TimesheetMarkGrid
            key={search.trim() || personId ? 'filtered' : 'all'}
            data={displaySummary}
            records={records}
            year={year}
            month={month}
            revealEmployees={Boolean(search.trim() || personId)}
          />
        </div><div className="ts-view-pane" hidden={viewMode !== 'breaks'}>{
          attendanceReport ? (
            <TimesheetAttendanceReport data={attendanceReport} search={search} filter={attendanceFilter} onFilterChange={setAttendanceFilter} />
          ) : attendanceQuery.isError ? (
            <div className="empty" role="alert">Не удалось загрузить посещаемость. <button type="button" className="btn btn-light" onClick={() => void attendanceQuery.refetch()}>Повторить</button></div>
          ) : (
            attendanceQuery.isFetching ? <LoadingSkeleton variant="table" label="Загрузка посещаемости" /> : <div className="empty" role="status">Нет данных посещаемости</div>
          )
        }</div><div className="ts-view-pane" hidden={viewMode !== 'detail'}>{(visitedDetail || viewMode === 'detail') && <>{filteredRows.length === 0 ? (
          <div className="empty">Табель пуст</div>
        ) : (
          <div ref={detailScroll} className="table-wrap ts-detail-scroll" tabIndex={0} role="region" aria-label="Детальный табель">
            <table className="ts-detail-table">
              <colgroup>
                <col style={{ width: '21%' }} /><col style={{ width: '11%' }} />
                <col style={{ width: '10%' }} /><col style={{ width: '10%' }} />
                <col style={{ width: '21%' }} /><col style={{ width: '8%' }} />
                <col style={{ width: '19%' }} />
              </colgroup>
              <thead>
                <tr>
                  <th>Сотрудник</th>
                  <th>Дата</th>
                  <th>Приход</th>
                  <th>Уход</th>
                  <th>Перерывы</th>
                  <th>Часы</th>
                  <th>Примечание</th>
                </tr>
              </thead>
              <tbody>
                <EmployeeTableRows items={visibleDetailRows} columns={7}>{row => (
                  <tr key={row.id}>
                    <th scope="row" className="ts-detail-person"><EmployeeName personId={row.personId} name={row.person?.name || row.personId} month={`${year}-${String(month).padStart(2, '0')}`} /></th>
                    <td>{formatDate(row.date)}</td>
                    <td>{row.arrival || '—'}</td>
                    <td>{row.departure || '—'}</td>
                    <td>
                      {row.breaks.length > 0 ? <>
                        {row.breaks.slice(0, 2).map((b, index) => <div className="ts-detail-interval" key={index}>
                          {b.start || '—'} – {b.end || '—'}{b.reason && <small>{b.reason}</small>}
                        </div>)}
                        {row.breaks.length > 2 && <details className="ts-detail-breaks">
                          <summary>Ещё {row.breaks.length - 2}</summary>
                          {row.breaks.slice(2).map((b, index) => <div className="ts-detail-interval" key={index}>
                            {b.start || '—'} – {b.end || '—'}{b.reason && <small>{b.reason}</small>}
                          </div>)}
                        </details>}
                      </> : '—'}
                    </td>
                    <td className="ts-detail-hours">{row.hours == null ? '—' : row.hours.toLocaleString('ru', { maximumFractionDigits: 2 })}</td>
                    <td className="ts-detail-note">{row.note || '—'}</td>
                  </tr>
                )}</EmployeeTableRows>
              </tbody>
            </table>
          </div>
        )}{filteredRows.length > 50 && <div className="ts-detail-pagination"><span role="status">{currentDetailPage * 50 + 1}–{Math.min((currentDetailPage + 1) * 50, filteredRows.length)} из {filteredRows.length} записей</span><div className="actions"><ActionButton className="btn btn-light" aria-label="Предыдущая страница табеля" disabled={!currentDetailPage} onClick={() => setDetailPage(currentDetailPage - 1)}><ChevronLeft size={16} /></ActionButton><ActionButton className="btn btn-light" aria-label="Следующая страница табеля" disabled={currentDetailPage + 1 >= detailPageCount} onClick={() => setDetailPage(currentDetailPage + 1)}><ChevronRight size={16} /></ActionButton></div></div>}<div className="ts-table-summary"><strong>Итого: {filteredRows.reduce((sum, row) => sum + (row.hours ?? 0), 0).toLocaleString('ru', { maximumFractionDigits: 2 })} ч</strong><span>{filteredRows.length} записей</span><TableScrollControls target={detailScroll} /></div></>}</div></>}
      </div>

      <TimesheetRecordModal
        isOpen={arrivalOpen}
        onClose={() => setArrivalOpen(false)}
        onSaved={reload}
        mode="arrival"
      />
      <TimesheetRecordModal
        isOpen={departureOpen}
        onClose={() => setDepartureOpen(false)}
        onSaved={reload}
        mode="departure"
      />
      <TimesheetRecordModal
        isOpen={breakOpen}
        onClose={() => setBreakOpen(false)}
        onSaved={reload}
        mode="break"
      />
      <TimesheetMassFillModal
        isOpen={massFillOpen}
        onClose={() => setMassFillOpen(false)}
        onSaved={reload}
        year={year}
        month={month}
      />
      <TimesheetSkudModal
        isOpen={skudOpen}
        onClose={() => setSkudOpen(false)}
        onSaved={reload}
        year={year}
        month={month}
      />
    </div>
  );
}
