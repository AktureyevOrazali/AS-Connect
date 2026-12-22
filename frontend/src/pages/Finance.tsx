import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { contentLayout } from '../utils/contentLayout';
import { ArrowRight, RefreshCw as ActionRefreshCwIcon } from '../icons';
import { ActionButton } from '../components/ActionButton';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { operationsApi } from '../api/operations';
import { FinanceMovement } from '../components/FinanceMovement';
import { useAuthStore } from '../store/auth';
import { formatCurrency, formatDate } from '../utils/format';
import { documentTitle } from '../utils/documentSubjects';
import { TableExportButton } from '../components/TableExportButton';
import { advanceSheets } from '../utils/advanceExport';
import '../styles/operations.css';
import '../styles/spending-dashboard.css';
import '../styles/analytics-pages.css';

export function FinancePage() {
  const userId = useAuthStore(state => state.user?.id);
  const query = useQuery({
    queryKey: ['advance-ledger', userId],
    queryFn: operationsApi.advances,
    refetchInterval: 15000,
  });
  const rows = query.data || [];
  const overdue = rows.filter(item => item.overdue);

  return <div className="operations-page analytics-workspace finance-overview" {...contentLayout(rows.length, 'dashboard')}>
    <div className="expense-heading page-controls">
      
      <div className="actions">
        <TableExportButton name="Финансовый обзор" disabled={query.isError || !rows.length} sheets={advanceSheets(rows)} />
        <Link className="btn btn-light" to="/advances">Заявки на аванс</Link>
        <Link className="btn btn-primary" to="/advance-ledger">Учёт и авансовые отчёты</Link>
      </div>
    </div>
    {query.isPending ? <LoadingSkeleton variant="cards" rows={3} label="Загрузка финансовых данных" />
      : query.isError ? <div className="notice" role="alert">Финансовые данные не загрузились. <ActionButton icon={<ActionRefreshCwIcon size={18} />} className="btn btn-light" onClick={() => void query.refetch()}>Повторить</ActionButton></div>
      : <>
        <FinanceMovement rows={rows} />
        {overdue.length > 0 && <div className="notice">Просроченный остаток: {formatCurrency(overdue.reduce((sum, item) => sum + item.balance, 0))}. <Link className="link-arrow" to="/advance-ledger?overdue=true">Проверить просрочки <ArrowRight size={15} aria-hidden="true" /></Link></div>}
        {rows.length > 0 && <section className="personal-card operation-detail analytics-register">
          <div className="page-head"><h3>Авансы и остатки</h3><span>{rows.length} документов</span></div>
          <div className="table-wrap"><table>
            <thead><tr><th>Документ / сотрудник</th><th>Статус</th><th>Выдано</th><th>Расходы</th><th>Возвращено</th><th>Остаток</th><th>Срок отчёта</th></tr></thead>
            <tbody>{rows.map(item => <tr key={item.document.id}>
              <td><Link to={`/advance-ledger?document=${item.document.id}`}>{documentTitle(item.document)}</Link><div>{item.document.person?.name || 'Сотрудник не указан'}</div></td>
              <td>{item.document.status}</td><td>{formatCurrency(item.issued)}</td><td>{formatCurrency(item.expenses)}</td><td>{formatCurrency(item.returned)}</td><td>{formatCurrency(item.balance)}</td>
              <td className={item.overdue ? 'operation-overdue' : undefined}>{item.document.endDate ? formatDate(item.document.endDate) : 'Не указан'}{item.overdue && ' · просрочен'}</td>
            </tr>)}</tbody>
          </table></div>
        </section>}
      </>}
  </div>;
}
