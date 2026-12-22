import { SearchExpand } from "../components/SearchExpand";
import { contentLayout } from '../utils/contentLayout';
import { FilterX as ActionFilterXIcon, RefreshCw as ActionRefreshCwIcon, Upload as ActionUploadIcon } from '../icons';
import { ActionButton } from '../components/ActionButton';
import { TableExportButton } from '../components/TableExportButton';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/axios';
import { departmentsApi } from '../api/departments';
import { useAuthStore } from '../store/auth';
import { authRoles } from '../utils/auth';
import { TableSkeleton } from '../components/LoadingSkeleton';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { collectPages } from '../api/pagination';
import type { ExportSheet } from '../utils/tableExport';

interface AuditEntry { id: string; date: string; role: string; type: string; object: string; action: string; departmentId?: string; user?: { name: string; email: string } }

export function AuditPage() {
  const userId = useAuthStore(state => state.user?.id);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search.trim());
  const query = useQuery({ queryKey: ['audit', userId, page, debouncedSearch], queryFn: async ({ signal }) => {
    const [response, departments] = await Promise.all([api.get<{ items: AuditEntry[]; total: number }>('/audit/page', { params: { page, limit: 50, search: debouncedSearch }, signal }), departmentsApi.getAll()]);
    return { entries: response.data.items, total: response.data.total, departments };
  }, enabled: search.trim() === debouncedSearch });
  const rows = query.data?.entries || [];
  const exportAudit = async (): Promise<ExportSheet[]> => {
    const entries = await collectPages(page => api.get<{ items: AuditEntry[]; total: number; limit: number }>('/audit/page', { params: { page, limit: 100, search: debouncedSearch } }).then(res => res.data));
    return [{ name: 'Журнал', columns: ['Дата', 'Пользователь', 'Роль', 'Подразделение', 'Раздел', 'Объект', 'Действие'], rows: entries.map(e => [e.date, e.user?.name || e.user?.email, authRoles.find(role => role.value === e.role)?.label || e.role, query.data?.departments.find(d => d.id === e.departmentId)?.name, e.type, e.object, e.action]) }];
  };
  return <div {...contentLayout(rows.length, 'table')}>
    
    <div className="card"><div className="toolbar"><SearchExpand aria-label="Поиск по журналу действий" placeholder="Пользователь, документ, действие" value={search} onValueChange={nextValue => { setSearch(nextValue); setPage(1); }} />{search && <ActionButton icon={<ActionFilterXIcon size={18} />} className="btn btn-light" onClick={() => { setSearch(''); setPage(1); }}>Сбросить поиск</ActionButton>}<span role="status">Найдено: {query.data?.total || 0}</span><div className="actions"><TableExportButton name="Журнал действий" loadSheets={exportAudit} disabled={query.isPending || query.isError} sheets={[{ name: "Журнал", columns: ["Дата", "Пользователь", "Роль", "Подразделение", "Раздел", "Объект", "Действие"], rows: rows.map(e => [e.date, e.user?.name || e.user?.email, authRoles.find(role => role.value === e.role)?.label || e.role, query.data?.departments.find(d => d.id === e.departmentId)?.name, e.type, e.object, e.action]) }]} /><ActionButton icon={query.isFetching ? (<ActionUploadIcon size={18} />) : (<ActionRefreshCwIcon size={18} />)} className="btn btn-light" disabled={query.isFetching} onClick={() => void query.refetch()}>{query.isFetching ? 'Загрузка…' : 'Обновить'}</ActionButton></div></div>
      <div className="table-wrap" tabIndex={0} role="region" aria-label="Журнал действий, прокручивается по горизонтали"><table><thead><tr><th>Дата</th><th>Пользователь</th><th>Роль</th><th>Подразделение</th><th>Раздел</th><th>Объект</th><th>Действие</th></tr></thead><tbody>{query.isPending ? <TableSkeleton columns={7} /> : query.isError ? <tr><td colSpan={7}><div className="dashboard-empty" role="alert"><b>Не удалось загрузить журнал</b><ActionButton icon={<ActionRefreshCwIcon size={18} />} className="btn btn-light" onClick={() => void query.refetch()}>Повторить</ActionButton></div></td></tr> : rows.length ? rows.map(entry => <tr key={entry.id}><td>{new Date(entry.date).toLocaleString('ru-RU')}</td><td>{entry.user?.name || entry.user?.email || '—'}</td><td>{authRoles.find(role => role.value === entry.role)?.label || entry.role}</td><td>{query.data?.departments.find(item => item.id === entry.departmentId)?.name || '—'}</td><td>{entry.type}</td><td>{entry.object}</td><td>{entry.action}</td></tr>) : <tr><td colSpan={7}><div className="dashboard-empty"><b>{search ? 'Записи не найдены' : 'Пока нет записей'}</b></div></td></tr>}</tbody></table></div><nav className="toolbar" aria-label="Страницы журнала"><button className="btn btn-light" disabled={page === 1 || query.isPending} onClick={() => setPage(page - 1)}>Назад</button><span>Страница {page} из {Math.max(1, Math.ceil((query.data?.total || 0) / 50))}</span><button className="btn btn-light" disabled={query.isPending || page * 50 >= (query.data?.total || 0)} onClick={() => setPage(page + 1)}>Далее</button></nav>
    </div>
  </div>;
}
