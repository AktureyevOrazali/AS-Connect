import { PageToolbar } from '../components/PageToolbar';
import { contentLayout } from '../utils/contentLayout';
import { RefreshCw as ActionRefreshCwIcon } from '../icons';
import { FilterBar } from '../components/FilterBar';
import { ActionButton } from '../components/ActionButton';
import { documentTitle } from '../utils/documentSubjects';
import { TableExportButton } from '../components/TableExportButton';
import { documentSheets } from '../utils/documentExport';
import { DocumentDetailModal } from '../components/DocumentDetailModal';
import { Plus, BarChart3 } from '../icons';
import { useEffect, useMemo, useState } from 'react';
import { documentsApi, type Document } from '../api/documents';
import { departmentsApi } from '../api/departments';
import type { Department } from '../types';
import { TripModal } from '../components/TripModal';
import { TripCalendar } from '../components/TripCalendar';
import { useAuthStore } from '../store/auth';
import { Link, useLocation } from 'react-router-dom';
import { documentRegion, requested } from '../utils/spending';
import '../styles/spending.css';
import { formatDate, formatCurrency } from '../utils/format';

const statuses = ['Черновик', 'Создано', 'На подпись', 'Подписан', 'На согласовании', 'Завершено', 'Отклонено'];

export function TripsPage() {
  const calendar = useLocation().pathname === '/trip-calendar';
  const canReadReports = useAuthStore(state => state.user?.permissions?.includes('reports:read'));
  const [documents, setDocuments] = useState<Document[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [detailDoc, setDetailDoc] = useState<Document | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [regionFilter, setRegionFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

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
    <div className="trips-workspace" {...contentLayout(filtered.length, calendar ? 'calendar' : 'table')}>
      {loadError && <div className="notice" role="alert">{loadError} <ActionButton icon={<ActionRefreshCwIcon size={18} />} className="btn btn-light" onClick={load}>Повторить</ActionButton></div>}
      <PageToolbar actions={<div className="actions">{canReadReports && <Link className="btn btn-light toolbar-text-action" to="/spending?type=TRIP" title="Аналитика расходов" aria-label="Аналитика расходов"><BarChart3 size={16} /><span>Аналитика расходов</span></Link>}<TableExportButton name="Командировки" disabled={loading || !!loadError} sheets={[...documentSheets(filtered)]} /><ActionButton type="button" className="btn btn-primary create-actions" onClick={() => setModalOpen(true)}><Plus size={16} /> Новая командировка</ActionButton></div>}><nav className="trip-view-tabs" aria-label="Вид командировок"><Link className={`btn btn-light${!calendar ? ' active' : ''}`} to="/trips" aria-current={!calendar ? 'page' : undefined}>Список</Link><Link className={`btn btn-light${calendar ? ' active' : ''}`} to="/trip-calendar" aria-current={calendar ? 'page' : undefined}>Календарь</Link></nav></PageToolbar>
      <div className="card trip-register">
        <FilterBar title="Фильтры командировок" activeCount={[departmentFilter, statusFilter, regionFilter].filter(Boolean).length} onReset={() => { setSearch(''); setStatusFilter(''); setDepartmentFilter(''); setRegionFilter(''); }} search={<input aria-label="Поиск: Номер, цель, место назначения" placeholder="Номер, цель, место назначения" value={search} onChange={(e) => setSearch(e.target.value)} />}>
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
        <div className="trip-register-caption"><span>{loading ? 'Загрузка…' : `Командировок: ${filtered.length}`}</span><span>Запрошено: {formatCurrency(filtered.filter(d => !d.rejected && d.status !== 'Отклонено').reduce((sum, d) => sum + requested(d), 0))}</span></div>
        {!calendar && <div className="table-wrap document-table" tabIndex={0} role="region" aria-label="Таблица, прокручивается по горизонтали">
          <table>
            <thead>
              <tr><th>Поездка</th><th>Подразделение / участники</th><th>Период</th><th className="amount">Бюджет</th><th>Статус</th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5}><div className="empty">Загрузка...</div></td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={5}><div className="empty">{search || statusFilter || departmentFilter || regionFilter ? 'Командировки не найдены' : 'Командировок пока нет'}</div></td></tr>
              ) : (
                filtered.map((d) => {
                  const employees = (d.data?.employees as Array<{ personId: string }>) || [];
                  return (
                    <tr key={d.id}>
                      <td><button type="button" className="trip-open" onClick={() => setDetailDoc(d)}>{d.destination || 'Место не указано'}</button><small>{documentTitle(d)}</small><small>{d.number || d.id.slice(0, 6)} · {documentRegion(d)}</small></td>
                      <td>{d.department?.name || '—'}<small>Участников: {employees.length}</small></td>
                      <td>{d.startDate && d.endDate ? `${formatDate(d.startDate)} – ${formatDate(d.endDate)}` : '—'}</td>
                      <td className="amount">{formatCurrency(d.amount)}</td>
                      <td><span className={`status ${d.rejected ? 'status-red' : ['Подписан', 'Завершено'].includes(d.status) ? 'status-green' : 'status-blue'}`}>{d.status}</span></td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>}
      </div>
      {calendar && (loading ? <div className="empty" role="status">Загрузка графика…</div> : !loadError && <TripCalendar documents={filtered} onOpen={setDetailDoc} />)}

      <TripModal key={modalOpen ? 'trip-open' : 'trip-closed'} isOpen={modalOpen} onClose={() => setModalOpen(false)} onSaved={load} />
      {detailDoc && <DocumentDetailModal document={documents.find(doc => doc.id === detailDoc.id) || detailDoc} isOpen onClose={() => setDetailDoc(null)} onSaved={load} />}
    </div>
  );
}
