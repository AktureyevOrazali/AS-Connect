import { SearchExpand } from "../../components/SearchExpand";
import { contentLayout } from '../../utils/contentLayout';
import { ArrowRight, ChevronLeft, ChevronRight, Save as ActionSaveIcon, SlidersHorizontal } from '../../icons';
import { ActionButton } from '../../components/ActionButton';
import { useId, useRef, useState, useSyncExternalStore } from 'react';
import { Link, useSearchParams, useLocation } from 'react-router-dom';
import { documentTitle } from '../../utils/documentSubjects';
import { useQuery } from '@tanstack/react-query';
import { operationsApi, type AdvanceLedger } from '../../api/operations';
import { planningApi } from '../../api/planning';
import { useAuthStore } from '../../store/auth';
import { TableExportButton } from '../../components/TableExportButton';
import { advanceSheets } from '../../utils/advanceExport';
import { portalDate } from '../../utils/analytics';
import { formatCurrency, formatDate } from '../../utils/format';
import { ExpenseReport } from '../../components/ExpenseReport';
import { PageSummary } from '../../components/PageSummary';
import { FinanceMovement } from '../../components/FinanceMovement';
import { PillGlide } from '../../components/PillGlide';
import { DialogShell } from '../../components/DialogShell';
import { EmptyState } from '../../components/EmptyState';
import "../../styles/operations.css";
import '../../styles/spending-dashboard.css';
import '../../styles/analytics-pages.css';
import { QueryState } from './shared';
import { errorText } from './messages';

const advanceFilters = [
  { value: 'all', label: 'Все авансы', matches: () => true },
  { value: 'balance', label: 'С остатком', matches: (item: AdvanceLedger) => item.balance > 0 },
  { value: 'overdue', label: 'Просрочены', matches: (item: AdvanceLedger) => item.overdue },
] as const;
const advanceSorts = {
  original: null,
  due: (a: AdvanceLedger, b: AdvanceLedger) => (a.document.endDate || '9999').localeCompare(b.document.endDate || '9999'),
  balance: (a: AdvanceLedger, b: AdvanceLedger) => b.balance - a.balance,
};

const ledgerPageSizes = [
  ['(max-width: 760px) and (max-height: 759px)', 1],
  ['(max-width: 760px)', 2],
  ['(min-width: 1200px) and (min-height: 800px)', 6],
] as const;

function subscribeLedgerViewport(onChange: () => void) {
  const queries = ledgerPageSizes.map(([query]) => window.matchMedia(query));
  queries.forEach(query => query.addEventListener('change', onChange));
  return () => queries.forEach(query => query.removeEventListener('change', onChange));
}

function ledgerPageSize() {
  return ledgerPageSizes.find(([query]) => window.matchMedia(query).matches)?.[1] ?? 3;
}

function AdvanceCard({ item, onOpen }: { item: AdvanceLedger; onOpen: () => void }) {
  return <button type="button" className="ledger-card" aria-haspopup="dialog" data-balance={item.balance > 0} onClick={onOpen}>
    <span className="ledger-card-heading">
      <span className="ledger-card-name">
        <strong>{documentTitle(item.document)}</strong>
        {item.document.person?.name && <small>{item.document.person.name}</small>}
      </span>
      <ArrowRight size={16} aria-hidden="true" />
    </span>
    <span className="ledger-card-totals">
      <span><small>Запрошено</small><strong>{formatCurrency(Number(item.document.amount || 0))}</strong></span>
      <span><small>Остаток</small><strong>{formatCurrency(item.balance)}</strong></span>
    </span>
    <span className="ledger-status">
      <span className="ledger-status-chip">{item.document.status}</span>
      {item.document.endDate && <span>До {formatDate(item.document.endDate)}</span>}
      {item.overdue && <strong className="operation-overdue">Просрочен</strong>}
    </span>
  </button>;
}

function AdvanceDetail({
  item,
  refresh,
  onClose,
}: {
  item: AdvanceLedger;
  refresh: () => unknown;
  onClose: () => void;
}) {
  const userId = useAuthStore(state => state.user?.id);
  const report = useQuery({
    queryKey: ['expense-report', userId, item.document.id],
    queryFn: () => planningApi.expenses(item.document.id),
  });
  const receiptCount = report.data?.items.reduce((count, expense) => count + expense.files.length, 0);
  const [tab, setTab] = useState<'operations' | 'receipts'>('operations');
  const tabId = useId();
  const body = useRef<HTMLDivElement>(null);
  const tabs = [
    { id: 'operations', label: `Операции · ${item.entries.length}` },
    { id: 'receipts', label: `Отчёт и чеки · ${receiptCount ?? (report.isError ? '—' : '…')}` },
  ] as const;
  const selectTab = (next: typeof tab) => {
    if (tab === next) return;
    setTab(next);
    body.current?.scrollTo({ top: 0, behavior: 'instant' });
  };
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
    <DialogShell isOpen onClose={onClose} title={documentTitle(item.document)} className="modal ledger-detail">
      <div className="ledger-detail-overview">
      {item.document.person?.name && <p className="ledger-person">{item.document.person.name}</p>}
      <PageSummary label="Движение аванса" items={[
          [Number(item.document.amount || 0), "Запрошено"],
          [item.issued, "Выдано"],
          [item.expenses, "Расходы"],
          [item.returned, "Возвращено"],
          [item.balance, "Остаток"],
        ].map(([value, label]) => ({ label: String(label), value: formatCurrency(Number(value)) }))} />
      <div className="ledger-status">
        <span className="ledger-status-chip">{item.document.status}</span>
        <span>{item.document.endDate ? `Отчёт до ${formatDate(item.document.endDate)}` : 'Срок отчёта не указан'}</span>
        {item.overdue && <strong className="operation-overdue">Просрочен</strong>}
        <Link className="ledger-detail-document" to={`/service-docs?scope=all&document=${item.document.id}`}>Документ <ArrowRight size={14} aria-hidden="true" /></Link>
      </div>
      <PillGlide className="finance-segments ledger-detail-tabs" role="tablist" aria-label="Детали аванса">
        {tabs.map(({ id, label }) => <button key={id} type="button" role="tab" id={`${tabId}-${id}`}
          aria-selected={tab === id} aria-controls={`${tabId}-panel-${id}`} tabIndex={tab === id ? 0 : -1}
          onClick={() => selectTab(id)}
          onKeyDown={event => {
            const key = event.key;
            if (key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== 'Home' && key !== 'End') return;
            event.preventDefault();
            const next = key === 'Home' ? 'operations' : key === 'End' ? 'receipts' : id === 'operations' ? 'receipts' : 'operations';
            selectTab(next);
            document.getElementById(`${tabId}-${next}`)?.focus();
          }}>{label}</button>)}
      </PillGlide>
      </div>
      <div className="modal-body" ref={body}>
      <section role="tabpanel" id={`${tabId}-panel-operations`} aria-labelledby={`${tabId}-operations`} tabIndex={0} hidden={tab !== 'operations'}>
        {item.entries.length ? <div className="table-wrap" tabIndex={0} role="region" aria-label="История операций">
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
      </div> : <p className="ledger-no-entries">Операций пока нет.</p>}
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
      </section>
      <section role="tabpanel" id={`${tabId}-panel-receipts`} aria-labelledby={`${tabId}-receipts`} tabIndex={0} hidden={tab !== 'receipts'}>
        <ExpenseReport documentId={item.document.id} query={report} />
      </section>
      </div>
    </DialogShell>
  );
}

export function AdvanceLedgerPage() {
  const user = useAuthStore((s) => s.user);
  const { pathname } = useLocation();
  const personal = pathname === '/my-advance-reports';
  const isFinance = !personal && user?.permissions?.some(permission => ['finance:read', 'finance:manage'].includes(permission));
  const [params, setParams] = useSearchParams();
  const documentId = params.get('document');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<(typeof advanceFilters)[number]['value']>(() => params.get('overdue') === 'true' ? 'overdue' : 'all');
  const [sort, setSort] = useState<keyof typeof advanceSorts>('original');
  const [page, setPage] = useState(0);
  const pageSize = useSyncExternalStore(subscribeLedgerViewport, ledgerPageSize);
  const query = useQuery({
    queryKey: ["advance-ledger", user?.id],
    queryFn: operationsApi.advances,
  });
  const scoped = (query.data || []).filter(
    (item) =>
      !personal || item.document.authorId === user?.id || item.document.personId === user?.personId,
  );
  const activeAdvance = scoped.find(item => item.document.id === documentId);
  const searchTerm = search.trim().toLocaleLowerCase('ru-RU');
  const matchesSearch = scoped.filter(item =>
    `${documentTitle(item.document)} ${item.document.subject || ''} ${item.document.person?.name || ''}`
      .toLocaleLowerCase('ru-RU').includes(searchTerm),
  );
  const rows = matchesSearch.filter(advanceFilters.find(option => option.value === filter)!.matches);
  const compare = advanceSorts[sort];
  if (compare) rows.sort(compare);
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const start = currentPage * pageSize;
  const visible = rows.slice(start, start + pageSize);
  const toolbarFilters = Number(!!searchTerm) + Number(sort !== 'original');
  const setDocument = (id?: string) => {
    const next = new URLSearchParams(params);
    if (id) next.set('document', id);
    else next.delete('document');
    setParams(next, { replace: true });
  };
  const resetFilters = () => { setSearch(''); setFilter('all'); setSort('original'); setPage(0); };
  return (
    <div className="operations-page analytics-workspace advance-ledger-page" {...contentLayout(rows.length, 'dashboard')}>
      <div className="expense-heading page-controls">
        <div>
          <h2>{personal ? 'Мои авансовые отчёты' : 'Учёт авансов'}</h2>
          {!isFinance && <Link to="/advances">Заявки на аванс</Link>}
        </div>
        <div className="expense-controls"><button type="button" className={`expense-filter-button${toolbarFilters ? ' is-active' : ''}`} onClick={() => setFiltersOpen(true)}><SlidersHorizontal size={15} />Фильтры{toolbarFilters > 0 && <span>{toolbarFilters}</span>}</button><TableExportButton
          name="Учёт авансов"
          disabled={query.isError || !rows.length}
          sheets={advanceSheets(rows)}
        /></div>
      </div>
      {!query.isError && scoped.length > 0 && <FinanceMovement rows={scoped} compact />}
      {filtersOpen && <DialogShell isOpen onClose={() => setFiltersOpen(false)} title="Фильтры авансов" className="modal expense-dialog filter-dialog"><div className="modal-body expense-filter-form">
        <div className="form-group full">
        <label htmlFor="advance-search">Сотрудник или документ</label>
        <SearchExpand
          id="advance-search"
          aria-label="Поиск аванса"
          placeholder="Сотрудник или документ"
          value={search}
          onValueChange={value => { setSearch(value); setPage(0); }}
        />
        </div>
        <div className="form-group full">
          <label htmlFor="advance-sort">Сортировка</label>
          <select id="advance-sort" value={sort} onChange={event => { setSort(event.target.value as keyof typeof advanceSorts); setPage(0); }}>
            <option value="original">По дате заявки</option>
            <option value="due">По сроку отчёта</option>
            <option value="balance">По остатку</option>
          </select>
        </div>
      </div><div className="modal-foot"><button type="button" className="btn btn-light" onClick={resetFilters}>Сбросить</button><button type="button" className="btn btn-primary" onClick={() => setFiltersOpen(false)}>Готово</button></div></DialogShell>}
      {documentId && query.isSuccess && !activeAdvance && <p className="notice" role="status">Аванс по ссылке недоступен. <button type="button" className="link" onClick={() => setDocument()}>Закрыть</button></p>}
      {scoped.length > 0 && <div className="ledger-list-heading">
        <h3>Реестр авансов</h3>
        <PillGlide className="finance-segments" role="group" aria-label="Состояние авансов">
          {advanceFilters.map(option => <button key={option.value} type="button" aria-pressed={filter === option.value} onClick={() => { setFilter(option.value); setPage(0); }}>
            {option.label} <span>{matchesSearch.filter(option.matches).length}</span>
          </button>)}
        </PillGlide>
      </div>}
      <div className="advance-results" role="region" aria-label="Список авансов">
      <QueryState
        pending={query.isPending}
        error={query.isError}
        retry={query.refetch}
      />
      {visible.map(item => <AdvanceCard key={item.document.id} item={item} onOpen={() => setDocument(item.document.id)} />)}
      {query.data && !query.isError && !rows.length && (
        <EmptyState title={searchTerm || filter !== 'all' ? 'Авансов по выбранным фильтрам нет' : 'Авансов пока нет'}
          action={(searchTerm || filter !== 'all') && <button type="button" className="btn btn-light" onClick={resetFilters}>Сбросить фильтры</button>} />
      )}
      </div>
      {pageCount > 1 && <nav className="ledger-pagination" aria-label="Страницы авансов">
        <span role="status">{start + 1}–{start + visible.length} из {rows.length}</span>
        <button type="button" className="btn btn-light" aria-label="Предыдущая страница" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={17} /></button>
        <button type="button" className="btn btn-light" aria-label="Следующая страница" disabled={currentPage + 1 === pageCount} onClick={() => setPage(currentPage + 1)}><ChevronRight size={17} /></button>
      </nav>}
      {activeAdvance && <AdvanceDetail key={activeAdvance.document.id} item={activeAdvance} refresh={query.refetch} onClose={() => setDocument()} />}
    </div>
  );
}
