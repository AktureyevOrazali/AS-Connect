import type { AdvanceLedger } from '../api/operations';
import { formatCurrency } from '../utils/format';

export function FinanceMovement({ rows, compact = false }: { rows: AdvanceLedger[]; compact?: boolean }) {
  const totals = rows.reduce((sum, row) => ({
    issued: sum.issued + row.issued, expenses: sum.expenses + row.expenses,
    returned: sum.returned + row.returned, balance: sum.balance + row.balance,
  }), { issued: 0, expenses: 0, returned: 0, balance: 0 });
  const movements = [
    { label: compact ? 'Выдано' : 'Выдано сотрудникам', value: totals.issued, color: 'is-advance' },
    { label: compact ? 'Подтверждено' : 'Подтверждено расходами', value: totals.expenses, color: 'is-letter' },
    { label: 'Возвращено', value: totals.returned, color: 'is-trip' },
  ];
  const max = Math.max(1, ...movements.map(item => item.value));
  const overdue = rows.filter(row => row.overdue);
  const hasMovements = movements.some(item => item.value !== 0);
  if (!rows.length) return <p className="finance-movement-empty" role="status">Авансов для отображения движения средств пока нет.</p>;
  return <div className="expense-dashboard-top finance-movement" data-empty={!hasMovements}>
    <section className="personal-card expense-company-summary" aria-label="Остаток под отчёт">
      <header><h3>Остаток под отчёт</h3><span>Авансов: {rows.length}</span></header>
      <strong className="expense-company-value">{formatCurrency(totals.balance)}</strong>
      <div className="expense-company-split">
        <div><span>Подтвердить расходами или вернуть</span></div>
        <div><span>Просрочено: {overdue.length}</span><strong>{formatCurrency(overdue.reduce((sum, row) => sum + row.balance, 0))}</strong></div>
      </div>
    </section>
    <section className="personal-card finance-flow" aria-label="Движение средств">
      <header><h3>Движение средств</h3></header>
      {compact ? <>
        <dl className="ledger-flow-totals">{movements.map(item => <div key={item.label}>
          <dt>{item.label}</dt><dd>{formatCurrency(item.value)}</dd>
        </div>)}</dl>
        {!hasMovements && <p className="ledger-no-entries">Операций пока нет</p>}
      </> : hasMovements ? <div className="finance-flow-chart">{movements.map(item => <div className={`expense-article-row ${item.color}`} key={item.label}>
        <span>{item.label}</span><div className="expense-article-track"><span style={{ width: `${Math.max(0, item.value) / max * 100}%` }} /></div><strong>{formatCurrency(item.value)}</strong>
      </div>)}</div> : <p className="ledger-no-entries">Выдачи, подтверждённые расходы и возвраты ещё не зарегистрированы.</p>}
    </section>
  </div>;
}
