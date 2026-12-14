import { contentLayout } from '../../utils/contentLayout';
import { Save as ActionSaveIcon } from '../../icons';
import { ActionButton } from '../../components/ActionButton';
import { useState } from 'react';
import { Link, useSearchParams, useLocation } from 'react-router-dom';
import { documentTitle } from '../../utils/documentSubjects';
import { useQuery } from '@tanstack/react-query';
import { operationsApi, type AdvanceLedger } from '../../api/operations';
import { useAuthStore } from '../../store/auth';
import { TableExportButton } from '../../components/TableExportButton';
import { advanceSheets } from '../../utils/advanceExport';
import { portalDate } from '../../utils/analytics';
import { formatCurrency, formatDate } from '../../utils/format';
import { ExpenseReport } from '../../components/ExpenseReport';
import { PageSummary } from '../../components/PageSummary';
import { FinanceMovement } from '../../components/FinanceMovement';
import { SlidersHorizontal } from '../../icons';
import { DialogShell } from '../../components/DialogShell';
import { EmptyState } from '../../components/EmptyState';
import "../../styles/operations.css";
import '../../styles/spending-dashboard.css';
import '../../styles/analytics-pages.css';
import { QueryState } from './shared';
import { errorText } from './messages';

function AdvanceCard({
  item,
  refresh,
}: {
  item: AdvanceLedger;
  refresh: () => unknown;
}) {
  const [kind, setKind] = useState("ISSUE"),
    [amount, setAmount] = useState(""),
    [date, setDate] = useState(portalDate()),
    [note, setNote] = useState(""),
    [attachment, setAttachment] = useState(""),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false),
    [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const save = async () => {
    setPending(true);
    setError("");
    try {
      await operationsApi.entry(item.document.id, {
        kind,
        amount: Number(amount),
        date,
        note: note.trim(),
        requestId,
        attachmentId: attachment || undefined,
      });
      setAmount("");
      setNote("");
      setRequestId(crypto.randomUUID());
      await refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setPending(false);
    }
  };
  return (
    <article className="personal-card operation-detail ledger-card">
      <div className="page-head">
        <div>
          <h3>{documentTitle(item.document)}</h3>
        </div>
        <Link
          className="btn btn-light"
          to={`/service-docs?scope=all&document=${item.document.id}`}
        >
          Документ →
        </Link>
      </div>
      <PageSummary label="Движение аванса" items={[
          [Number(item.document.amount || 0), "Запрошено"],
          [item.issued, "Выдано"],
          [item.expenses, "Подтверждено расходами"],
          [item.returned, "Возвращено"],
          [item.balance, "Остаток"],
        ].map(([value, label]) => ({ label: String(label), value: formatCurrency(Number(value)) }))} />
      <p>
        Статус: {item.document.status} · срок отчёта:{" "}
        {item.document.endDate
          ? formatDate(item.document.endDate)
          : "не указан"}{" "}
        {item.overdue && <b className="operation-overdue"> · срок просрочен</b>}
      </p>
      {item.entries.length > 0 ? <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Дата</th>
              <th>Операция</th>
              <th>Сумма</th>
              <th>Основание</th>
              <th>Зарегистрировал</th>
            </tr>
          </thead>
          <tbody>
            {item.entries.map((entry) => (
              <tr key={entry.id}>
                <td>{formatDate(entry.date)}</td>
                <td>
                  {
                    {
                      ISSUE: "Выдача",
                      EXPENSE: "Подтверждённый расход",
                      RETURN: "Возврат",
                    }[entry.kind]
                  }
                </td>
                <td>{formatCurrency(Number(entry.amount))}</td>
                <td>{entry.note}</td>
                <td>{entry.createdByName}</td>
              </tr>
            ))}
            
          </tbody>
        </table>
      </div> : <p className="ledger-no-entries">Денежные операции ещё не зарегистрированы.</p>}
      {item.canManage &&
        item.document.status === "Подписан" &&
        item.document.signing?.verifiedAt && (
          <details>
            <summary>Зарегистрировать операцию</summary>
            <div className="operation-form">
              <label>
                Вид операции
                <select
                  value={kind}
                  onChange={(e) => {
                    setKind(e.target.value);
                    setRequestId(crypto.randomUUID());
                  }}
                >
                  <option value="ISSUE">Выдача</option>
                  <option value="RETURN">Возврат</option>
                </select>
              </label>
              <label>
                Сумма, ₸
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    setRequestId(crypto.randomUUID());
                  }}
                />
              </label>
              <label>
                Дата
                <input
                  type="date"
                  max={portalDate()}
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setRequestId(crypto.randomUUID());
                  }}
                />
              </label>
              <label>
                Основание / номер подтверждающего документа
                <textarea
                  minLength={3}
                  maxLength={2000}
                  value={note}
                  onChange={(e) => {
                    setNote(e.target.value);
                    setRequestId(crypto.randomUUID());
                  }}
                />
              </label>
              <label>
                Вложение документа
                <select
                  value={attachment}
                  onChange={(e) => {
                    setAttachment(e.target.value);
                    setRequestId(crypto.randomUUID());
                  }}
                >
                  <option value="">
                    Без вложения — основание указано выше
                  </option>
                  {(item.document.attachments || []).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.originalName}
                    </option>
                  ))}
                </select>
              </label>
              <ActionButton icon={<ActionSaveIcon size={18} />}
                className="btn btn-primary"
                disabled={
                  pending ||
                  !(Number(amount) > 0) ||
                  note.trim().length < 3 ||
                  !date
                }
                onClick={() => void save()}
              >
                Записать операцию
              </ActionButton>
            </div>
          </details>
        )}
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      <ExpenseReport documentId={item.document.id} />
    </article>
  );
}

export function AdvanceLedgerPage() {
  const user = useAuthStore((s) => s.user);
  const { pathname } = useLocation();
  const personal = pathname === '/my-advance-reports';
  const isFinance = !personal && user?.permissions?.some(permission => ['finance:read', 'finance:manage'].includes(permission));
  const [params] = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [search, setSearch] = useState(""),
    [overdue, setOverdue] = useState(params.get("overdue") === "true");
  const query = useQuery({
    queryKey: ["advance-ledger", user?.id],
    queryFn: operationsApi.advances,
  });
  const rows = (query.data || []).filter(
    (item) =>
      (!personal || item.document.authorId === user?.id || item.document.personId === user?.personId) &&
      (!params.get("document") ||
        item.document.id === params.get("document")) &&
      (!overdue || item.overdue) &&
      `${documentTitle(item.document)} ${item.document.subject || ''} ${item.document.person?.name}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <div className="operations-page analytics-workspace" {...contentLayout(rows.length, 'dashboard')}>
      <div className="expense-heading page-controls">
        <div>
          
          {!isFinance && <Link to="/advances">Вернуться к заявкам на аванс</Link>}
        </div>
        <div className="expense-controls"><button type="button" className={`expense-filter-button${search || overdue ? ' is-active' : ''}`} onClick={() => setFiltersOpen(true)}><SlidersHorizontal size={15} />Фильтры{(search || overdue) && <span>{Number(!!search) + Number(overdue)}</span>}</button><TableExportButton
          name="Учёт авансов"
          disabled={query.isError || !rows.length}
          sheets={advanceSheets(rows)}
        /></div>
      </div>
      {query.data && !query.isError && rows.length > 0 && <FinanceMovement rows={rows} />}
      {filtersOpen && <DialogShell isOpen onClose={() => setFiltersOpen(false)} title="Фильтры авансов" className="modal expense-dialog filter-dialog"><div className="modal-body expense-filter-form">
        <label className="form-group full">Сотрудник или документ
        <input
          aria-label="Поиск аванса"
          placeholder="Сотрудник или документ"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        </label>
        <label className="operation-checkbox">
          <input
            type="checkbox"
            checked={overdue}
            onChange={(e) => setOverdue(e.target.checked)}
          />{" "}
          Только просроченные
        </label>
        {params.get("document") && (
          <Link to={personal ? '/my-advance-reports' : '/advance-ledger'} className="btn btn-light">
            Все авансы
          </Link>
        )}
      </div><div className="modal-foot"><button type="button" className="btn btn-light" onClick={() => { setSearch(''); setOverdue(false); }}>Сбросить</button><button type="button" className="btn btn-primary" onClick={() => setFiltersOpen(false)}>Готово</button></div></DialogShell>}
      <div className="analytics-list-caption"><span>Авансов: {query.data ? rows.length : '…'}</span><span>{overdue ? 'Только просроченные' : 'Все статусы'}{search && ` · ${search}`}</span>{params.get('document') && <Link to={personal ? '/my-advance-reports' : '/advance-ledger'}>Все авансы →</Link>}</div>
      <div className="advance-results" tabIndex={0} role="region" aria-label="Список авансов">
      <QueryState
        pending={query.isPending}
        error={query.isError}
        retry={query.refetch}
      />
      {rows.map((item) => (
        <AdvanceCard
          key={item.document.id}
          item={item}
          refresh={query.refetch}
        />
      ))}
      {query.data && !query.isError && !rows.length && (
        <EmptyState title={params.get('document') ? 'Аванс не найден' : search || overdue ? 'Авансов по выбранным фильтрам нет' : 'Авансов пока нет'}
          description={search || overdue ? 'Измените условия поиска или сбросьте фильтры.' : undefined} />
      )}
      </div>
    </div>
  );
}
