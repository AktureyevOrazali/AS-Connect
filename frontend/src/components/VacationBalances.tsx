import { LoadingSkeleton } from './LoadingSkeleton';
import { SearchExpand } from "./SearchExpand";
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { vacationsApi } from '../api/vacations';
import { useAuthStore } from '../store/auth';
import { EmployeeName } from './EmployeeDirectory';
import { FilterBar } from './FilterBar';
import { TableExportButton } from './TableExportButton';

const dateLabel = (iso: string) => iso.slice(0, 10).split('-').reverse().join('.');

export function VacationBalances() {
  const userId = useAuthStore(state => state.user?.id);
  const [organizationId, setOrganizationId] = useState('');
  const [search, setSearch] = useState('');
  const query = useQuery({
    queryKey: ['vacation-balances', userId],
    queryFn: vacationsApi.getBalances,
  });
  if (query.isPending) return <LoadingSkeleton variant="table" toolbar label="Загрузка остатков отпусков" />;
  if (query.isError) return <div className="empty" role="alert">Не удалось загрузить остатки отпусков. <button className="btn btn-light" onClick={() => void query.refetch()}>Повторить</button></div>;
  const { asOf, items } = query.data;
  const organizations = [...new Map(items.map(item => [item.organization.id, item.organization])).values()];
  const name = search.trim().toLocaleLowerCase('ru');
  const filtered = items.filter(item =>
    (!organizationId || item.organization.id === organizationId) &&
    item.person.name.toLocaleLowerCase('ru').includes(name),
  );
  const columns = ['Сотрудник', 'Организация', 'Дата приёма', 'Начислено, к. д.', 'Использовано, к. д.', 'Остаток, к. д.'];

  return <section className="card">
    {asOf && <div className="vc-top"><span>Остатки на {dateLabel(asOf)}</span><span className="vc-count">Записей: {filtered.length}</span></div>}
    <FilterBar title="Фильтры остатков" activeCount={Number(Boolean(organizationId))} onReset={() => { setSearch(''); setOrganizationId(''); }}
      search={<SearchExpand aria-label="Поиск по имени сотрудника" placeholder="Поиск сотрудника" value={search} onValueChange={setSearch} />}
      trailing={<TableExportButton name={asOf ? `Остатки отпусков ${dateLabel(asOf)}` : 'Остатки отпусков'} disabled={!filtered.length} sheets={[{
        name: 'Остатки отпусков', columns,
        rows: filtered.map(item => [item.person.name, item.organization.name, item.hireDate ? dateLabel(item.hireDate) : null, item.accruedDays, item.usedDays, item.remainingDays]),
      }]} />}>
      <select aria-label="Организация" value={organizationId} onChange={event => setOrganizationId(event.target.value)}>
        <option value="">Все организации</option>
        {organizations.map(org => <option key={org.id} value={org.id}>{org.name}</option>)}
      </select>
    </FilterBar>
    <div className="table-wrap">
      <table className="table" aria-label="Остатки отпусков">
        <thead><tr>{columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
        <tbody>
          {filtered.map(item => <tr key={`${item.person.id}:${item.organization.id}`}>
            <td><EmployeeName personId={item.person.id} name={item.person.name} /></td>
            <td>{item.organization.name}</td>
            <td>{item.hireDate ? dateLabel(item.hireDate) : '—'}</td>
            <td>{item.accruedDays ?? '—'}</td>
            <td>{item.usedDays ?? '—'}</td>
            <td>{item.remainingDays}</td>
          </tr>)}
          {!filtered.length && <tr><td colSpan={columns.length} className="empty">{asOf ? 'Сотрудники не найдены' : 'Остатки отпусков ещё не загружены'}</td></tr>}
        </tbody>
      </table>
    </div>
  </section>;
}
