import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { contentLayout } from '../utils/contentLayout';
import { RefreshCw as ActionRefreshCwIcon } from '../icons';
import { FilterBar } from '../components/FilterBar';
import { ActionButton } from '../components/ActionButton';
import { documentTitle } from '../utils/documentSubjects';
import { TableExportButton } from '../components/TableExportButton';
import { documentSheets } from '../utils/documentExport';
import { DocumentDetailModal } from '../components/DocumentDetailModal';
import { DropdownMenu } from '../components/DropdownMenu';
import { DialogShell } from '../components/DialogShell';
import { EmployeeName } from '../components/EmployeeDirectory';
import { Plus, BarChart3, FileText } from '../icons';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { documentsApi, type Document } from '../api/documents';
import { departmentsApi } from '../api/departments';
import type { Department } from '../types';
import { TripModal } from '../components/TripModal';
import { TripCalendar } from '../components/TripCalendar';
import { CalendarMonthNavigation } from '../components/CalendarMonthNavigation';
import { useAuthStore } from '../store/auth';
import { Link } from 'react-router-dom';
import { documentRegion, requested } from '../utils/spending';
import { tripPeriod } from '../utils/tripCalendar';
import '../styles/spending.css';
import { formatCurrency, formatDate } from '../utils/format';
import type { CalendarPeriod } from './MyCalendar';

const statuses = ['Черновик', 'Создано', 'На подпись', 'Подписан', 'На согласовании', 'Завершено', 'Отклонено'];

export function TripsPage({ month, onMonthChange, calendarPicker }: CalendarPeriod & { calendarPicker: ReactNode }) {
  const canReadReports = useAuthStore(state => state.user?.permissions?.includes('reports:read'));
  const [documents, setDocuments] = useState<Document[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [detailDoc, setDetailDoc] = useState<Document | null>(null);
  const [preview, setPreview] = useState<Document | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [regionFilter, setRegionFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const load = () => {
    setLoading(true);
    setLoadError('');
    Promise.all([
      documentsApi.getAll({ type: 'TRIP' }),
      departmentsApi.getAll(),
    ]).then(([docs, d]) => {
      setDocuments(docs);
      setDepartments(d);
      setLoading(false);
    }).catch(() => { setLoadError('Не удалось загрузить данные'); setLoading(false); });
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    return documents.filter((d) => {
      const matchesSearch = !search ||
        documentTitle(d).toLowerCase().includes(search.toLowerCase()) ||
        d.subject?.toLowerCase().includes(search.toLowerCase()) ||
        d.destination?.toLowerCase().includes(search.toLowerCase()) ||
        d.number?.toLowerCase().includes(search.toLowerCase());
      const matchesDepartment = !departmentFilter || d.departmentId === departmentFilter;
      const matchesStatus = !statusFilter || d.status === statusFilter;
      return matchesSearch && matchesDepartment && matchesStatus && (!regionFilter || documentRegion(d) === regionFilter);
    });
  }, [documents, search, departmentFilter, statusFilter, regionFilter]);

  return (
    <div className="trips-workspace" {...contentLayout(filtered.length, 'calendar')}>
      {loadError && <div className="notice" role="alert">{loadError} <ActionButton icon={<ActionRefreshCwIcon size={18} />} className="btn btn-light" onClick={load}>Повторить</ActionButton></div>}
      <header className="calendar-toolbar month-register-toolbar trip-toolbar" aria-label="Управление календарём командировок">
        <CalendarMonthNavigation month={month} onMonthChange={onMonthChange} label="Месяц графика командировок" />
        <div className="calendar-toolbar-actions">
          {calendarPicker}
          <FilterBar title="Фильтры командировок" activeCount={[search, departmentFilter, statusFilter, regionFilter].filter(Boolean).length} onReset={() => { setSearch(''); setStatusFilter(''); setDepartmentFilter(''); setRegionFilter(''); }} search={null}>
          <input type="search" aria-label="Поиск командировок" placeholder="Номер, цель, место назначения" value={search} onChange={e => setSearch(e.target.value)} />
          <select aria-label="Подразделение" value={departmentFilter} onChange={(e) => setDepartmentFilter(e.target.value)}>
            <option value="">Все подразделения</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <select aria-label="Статус" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">Все статусы</option>
            {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select aria-label="Регион" value={regionFilter} onChange={e => setRegionFilter(e.target.value)}><option value="">Все регионы</option>{[...new Set(documents.map(documentRegion))].sort().map(region => <option key={region}>{region}</option>)}</select>
          </FilterBar>
          <TableExportButton name="Командировки" disabled={loading || !!loadError || !filtered.length} sheets={documentSheets(filtered)} />
          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen} label="Дополнительно">
            <Link to="/service-docs?type=TRIP"><FileText size={16} /> Командировочные документы</Link>
            {canReadReports && <Link to="/spending?type=TRIP"><BarChart3 size={16} /> Аналитика расходов</Link>}
          </DropdownMenu>
        </div>
        <button type="button" className="btn btn-primary calendar-create" onClick={() => setModalOpen(true)} aria-label="Новая командировка"><Plus size={16} aria-hidden="true" /> Поездка</button>
      </header>
      {loading ? <LoadingSkeleton variant="calendar" rows={4} label="Загрузка графика" /> : !loadError && <>
        <TripCalendar documents={filtered} onOpen={setPreview} month={month} />
        {filtered.length > 0 && <p className="trip-budget-caption">Запрошено по фильтру: {formatCurrency(filtered.filter(d => !d.rejected && d.status !== 'Отклонено').reduce((sum, d) => sum + requested(d), 0))}</p>}
      </>}

      <TripModal key={modalOpen ? 'trip-open' : 'trip-closed'} isOpen={modalOpen} onClose={() => setModalOpen(false)} onSaved={load} />
      {preview && <TripPreview document={preview} onClose={() => setPreview(null)} onOpen={() => { setDetailDoc(preview); setPreview(null); }} />}
      {detailDoc && <DocumentDetailModal document={documents.find(doc => doc.id === detailDoc.id) || detailDoc} isOpen onClose={() => setDetailDoc(null)} onSaved={load} />}
    </div>
  );
}

function TripPreview({ document: doc, onClose, onOpen }: { document: Document; onClose: () => void; onOpen: () => void }) {
  const period = tripPeriod(doc);
  const people = new Map<string, string | undefined>([[doc.personId, doc.person?.name]]);
  if (Array.isArray(doc.data?.employees)) {
    for (const item of doc.data.employees) {
      if (typeof item?.personId !== 'string' || people.has(item.personId)) continue;
      const name = item.name || item.personName;
      people.set(item.personId, typeof name === 'string' ? name : undefined);
    }
  }
  const title = doc.destination || documentTitle(doc);
  const amount = requested(doc);
  return <DialogShell isOpen title={title} onClose={onClose} className="calendar-event-detail trip-preview">
    <div className="modal-body">
      <dl className="calendar-event-summary">
        {period && <div><dt>Даты</dt><dd>{formatDate(period.start)}{period.end !== period.start && ` — ${formatDate(period.end)}`}</dd></div>}
        {doc.subject && doc.subject !== title && <div><dt>Цель</dt><dd>{doc.subject}</dd></div>}
        <div><dt>Участники</dt><dd><ul>{[...people].map(([id, name]) => <li key={id}><EmployeeName personId={id} name={name} interactive={false} /></li>)}</ul></dd></div>
        <div><dt>Статус</dt><dd>{doc.status === 'Создано' ? 'Черновик' : doc.status}</dd></div>
        {amount > 0 && <div><dt>Бюджет</dt><dd>{formatCurrency(amount)}</dd></div>}
      </dl>
    </div>
    <div className="modal-foot"><button type="button" className="btn btn-light" onClick={onOpen}>Открыть документ</button></div>
  </DialogShell>;
}
