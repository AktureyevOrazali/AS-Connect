import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { documentsApi, type Document } from '../api/documents';
import { operationsApi } from '../api/operations';
import { useAuthStore } from '../store/auth';
import { DialogShell } from '../components/DialogShell';
import { ArrowRight, SlidersHorizontal } from '../icons';
import { DocumentDetailModal } from '../components/DocumentDetailModal';
import { PillGlide } from '../components/PillGlide';
import { TableExportButton } from '../components/TableExportButton';
import { documentSheets } from '../utils/documentExport';
import { documentTitle } from '../utils/documentSubjects';
import { portalDate } from '../utils/analytics';
import { formatCurrency, formatDate } from '../utils/format';
import { departmentSpending, documentDay, documentRegion, groupSpending, inPeriod, isApprovedSpending, money, periodOperations, requested, spendingArticles, spendingTrend, spendingTypes } from '../utils/spending';
import '../styles/spending.css';
import '../styles/spending-dashboard.css';

type SpendingType = keyof typeof spendingTypes;
const breakdowns = [
  { key: 'articles', label: 'По статьям' },
  { key: 'regions', label: 'По регионам' },
  { key: 'departments', label: 'По подразделениям' },
] as const;
const compactAmount = new Intl.NumberFormat('ru-RU', { notation: 'compact', maximumFractionDigits: 1 });
const share = new Intl.NumberFormat('ru-RU', { style: 'percent', maximumFractionDigits: 1 });

export function SpendingPage() {
  const userId = useAuthStore(s => s.user?.id);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [department, setDepartment] = useState('');
  const [region, setRegion] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [expanded, setExpanded] = useState<SpendingType | null>(null);
  const [breakdown, setBreakdown] = useState<(typeof breakdowns)[number]['key']>('articles');
  const [compactView, setCompactView] = useState<'overview' | 'breakdown'>('overview');
  const [compactCategory, setCompactCategory] = useState<SpendingType>('TRIP');
  const [detail, setDetail] = useState<Document | null>(null);
  const query = useQuery({ queryKey: ['spending-documents', userId], queryFn: () => documentsApi.getAll({ analytics: true }), refetchInterval: 30000 });
  const ledgerQuery = useQuery({ queryKey: ['advance-ledger', userId, 'analytics'], queryFn: operationsApi.advanceAnalytics, refetchInterval: 30000 });
  const approved = (query.data || []).filter(d => d.type in spendingTypes && isApprovedSpending(d));
  const matches = (d: Document) => (!department || d.departmentId === department) && (!region || documentRegion(d) === region);
  const invalidPeriod = !!from && !!to && from > to;
  const filtered = approved.filter(d => matches(d) && inPeriod(documentDay(d), from, to));
  const operations = periodOperations((ledgerQuery.data || []).filter(l => isApprovedSpending(l.document) && matches(l.document)), from, to);
  const total = money(filtered.reduce((sum, d) => sum + requested(d), 0));
  const departments = departmentSpending(filtered);
  const filtersCount = [from, to, department, region].filter(Boolean).length;
  const periodLabel = from && to ? `${formatDate(from)} — ${formatDate(to)}` : from ? `С ${formatDate(from)}` : to ? `По ${formatDate(to)}` : 'За всё время';
  const rowsFor = (type: SpendingType) => filtered.filter(d => d.type === type);
  const sections = (Object.entries(spendingTypes) as [SpendingType, string][]).map(([type, label]) => {
    const docs = rowsFor(type);
    return { type, label, docs, amount: money(docs.reduce((sum, d) => sum + requested(d), 0)), articles: spendingArticles(docs), departments: departmentSpending(docs), regions: groupSpending(docs, documentRegion) };
  });
  const openDetail = (doc: Document) => { setExpanded(null); setDetail(doc); };
  const renderAmounts = (rows: { name: string; amount: number }[]) => rows.map((row, index) => <div className="expense-category-row" key={`${row.name}-${index}`}><span>{row.name}</span><strong>{formatCurrency(row.amount)}</strong></div>);
  const trend = spendingTrend(filtered, to || portalDate()).map(point => ({
    ...point, total: Object.values(point.amounts).reduce((sum, amount) => sum + amount, 0),
  }));
  const trendMax = Math.max(0, ...trend.map(point => point.total));
  const factAmount = (value: number) => ledgerQuery.isPending ? '…' : ledgerQuery.isError ? '—' : formatCurrency(value);
  const expandedSection = sections.find(s => s.type === expanded);

  return <div className="spending-page expense-overview" data-compact-view={compactView}>
    <header className="expense-heading page-controls">
      <div><h2>Аналитика расходов</h2><p>{periodLabel} · Согласованные суммы по документам</p></div>
      <div className="expense-controls"><button type="button" className={`expense-filter-button${filtersCount ? ' is-active' : ''}`} onClick={() => setFiltersOpen(true)}><SlidersHorizontal size={15} />Фильтры{filtersCount > 0 && <span>{filtersCount}</span>}</button><TableExportButton name="Согласованные расходы" disabled={query.isPending || query.isError || invalidPeriod} sheets={[{ name: 'По подразделениям', description: periodLabel, columns: ['Подразделение', 'Командировки, ₸', 'Служебные письма, ₸', 'Авансы, ₸', 'Всего согласовано, ₸', 'Документов'], rows: departments.map(row => [row.name, row.amounts.TRIP, row.amounts.LETTER, row.amounts.ADVANCE, row.amount, row.count]), columnFormats: ['text', 'money', 'money', 'money', 'money', 'integer'] }, ...documentSheets(filtered)]} /></div>
    </header>
    {invalidPeriod ? <div className="notice" role="alert">Проверьте порядок дат. <button className="link" onClick={() => setFiltersOpen(true)}>Изменить</button></div> : query.isPending ? <LoadingSkeleton variant="cards" rows={3} /> : query.isError ? <div className="notice" role="alert">Не удалось загрузить документы. <button className="btn btn-light" onClick={() => void query.refetch()}>Повторить</button></div> : <>
      <PillGlide className="finance-segments expense-compact-switch" role="group" aria-label="Раздел аналитики">
        <button type="button" aria-pressed={compactView === 'overview'} onClick={() => setCompactView('overview')}>Сводка</button>
        <button type="button" aria-pressed={compactView === 'breakdown'} onClick={() => setCompactView('breakdown')}>Структура расходов</button>
      </PillGlide>
      <div className="expense-dashboard-top">
        <section className="personal-card expense-company-summary" aria-label="Общие данные">
          <header><h3>Согласовано</h3><span>Документов: {filtered.length}</span></header>
          <strong className="expense-company-value">{formatCurrency(total)}</strong>
          <div className="expense-company-split">{sections.map(section => <div key={section.type}><span className={`expense-type-dot is-${section.type.toLowerCase()}`} /><span>{section.label}</span><strong>{formatCurrency(section.amount)}</strong></div>)}</div>
        </section>
        <section className="personal-card expense-trend-card" aria-label="Общая динамика расходов">
          <header><h3>Согласовано по месяцам</h3><span>6 месяцев</span></header>
          {trendMax > 0 ? <><div className="expense-trend-chart" role="img" aria-label={`Согласованные суммы за шесть месяцев: ${trend.map(point => `${point.month}: ${formatCurrency(point.total)}`).join('; ')}`}>
            {trend.map(point => <div className="expense-trend-column" key={point.month}>
              <strong title={formatCurrency(point.total)}>{compactAmount.format(point.total)} ₸</strong>
              <div className="expense-trend-bars">
                {sections.filter(section => point.amounts[section.type] > 0).map(section => <span key={section.type} className={`expense-trend-bar is-${section.type.toLowerCase()}`}
                  style={{ height: `${point.amounts[section.type] / trendMax * 100}%` }} title={`${section.label}: ${formatCurrency(point.amounts[section.type])}`} />)}
              </div><span>{point.label}</span>
            </div>)}
          </div>
          <div className="expense-trend-legend">{sections.map(section => <span key={section.type}><i className={`expense-type-dot is-${section.type.toLowerCase()}`} />{section.label}</span>)}</div></> : <p className="expense-trend-empty">За эти шесть месяцев согласованных сумм нет.</p>}
        </section>
      </div>
      <div className="expense-breakdown-heading">
        <h3>Структура расходов</h3>
        <select className="expense-compact-category" aria-label="Вид документов" value={compactCategory}
          onChange={event => setCompactCategory(event.target.value as SpendingType)}>
          {sections.map(section => <option key={section.type} value={section.type}>{section.label}</option>)}
        </select>
        <PillGlide className="finance-segments" role="group" aria-label="Разбивка расходов">
          {breakdowns.map(({ key, label }) => <button key={key} type="button" aria-pressed={breakdown === key} onClick={() => setBreakdown(key)}>{label}</button>)}
        </PillGlide>
      </div>
      <div className="expense-category-grid">
      {sections.map(section => {
        const rows = section[breakdown];
        return <section key={section.type} className={`personal-card expense-category-card expense-dashboard-category is-${section.type.toLowerCase()}`} aria-label={section.label} data-compact-selected={compactCategory === section.type}>
          <header><h3><i className="expense-type-dot" />{section.label}</h3><span>Документов: {section.docs.length}</span></header>
          <div className="expense-category-numbers"><strong>{formatCurrency(section.amount)}</strong><span>{share.format(total ? section.amount / total : 0)} от общей суммы</span></div>
          {rows.length > 0 ? <div className="expense-breakdown-rows">
            {rows.slice(0, 4).map((row, index) => <div className="expense-article-row" key={index}>
              <span title={row.name}>{row.name}</span><div className="expense-article-track" aria-hidden="true"><span style={{ width: `${section.amount ? Math.min(100, row.amount / section.amount * 100) : 0}%` }} /></div><strong>{formatCurrency(row.amount)}</strong>
            </div>)}
          </div> : <p className="expense-category-no-data">{section.docs.length ? 'Нет данных для этой разбивки' : 'Нет согласованных документов'}</p>}
          {section.type === 'ADVANCE' && <div className="expense-advance-facts" aria-label="Фактическое движение авансов">{ledgerQuery.isError ? <button className="link" onClick={() => void ledgerQuery.refetch()}>Повторить загрузку операций</button> : [['Выдано', operations.issued], ['Подтверждено', operations.expenses], ['Возвращено', operations.returned]].map(([label, value]) => <div key={label}><span>{label}</span><strong>{factAmount(Number(value))}</strong></div>)}</div>}
          {section.docs.length > 0 && <button type="button" className="expense-text-action expense-documents-action" aria-label={`Детализация: ${section.label}`} onClick={() => setExpanded(section.type)}>
            {rows.length > 4 ? `Все позиции (${rows.length}) и документы` : 'Детализация и документы'}<ArrowRight size={15} />
          </button>}
        </section>;
      })}
      </div>
    </>}
    {filtersOpen && <DialogShell isOpen onClose={() => setFiltersOpen(false)} title="Фильтры" className="modal expense-dialog filter-dialog"><div className="modal-body"><div className="expense-filter-form">
      <div className="form-group"><label htmlFor="expense-from">С даты</label><input id="expense-from" type="date" value={from} onChange={e => setFrom(e.target.value)} /></div>
      <div className="form-group"><label htmlFor="expense-to">По дату</label><input id="expense-to" type="date" min={from} value={to} onChange={e => setTo(e.target.value)} /></div>
      <div className="form-group full"><label htmlFor="expense-department">Подразделение</label><select id="expense-department" value={department} onChange={e => setDepartment(e.target.value)}><option value="">Все подразделения</option>{[...new Map(approved.map(d => [d.departmentId, d.department?.name || 'Без названия'])).entries()].map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></div>
      <div className="form-group full"><label htmlFor="expense-region">Регион</label><select id="expense-region" value={region} onChange={e => setRegion(e.target.value)}><option value="">Все регионы</option>{[...new Set(approved.map(documentRegion))].sort().map(r => <option key={r}>{r}</option>)}</select></div>
      {invalidPeriod && <p className="notice full" role="alert">Проверьте порядок дат.</p>}
    </div></div><div className="modal-foot"><button className="btn btn-light" type="button" onClick={() => { setFrom(''); setTo(''); setDepartment(''); setRegion(''); }}>Сбросить</button><button type="button" className="btn btn-primary" disabled={invalidPeriod} onClick={() => setFiltersOpen(false)}>Готово</button></div></DialogShell>}
    {expandedSection && <DialogShell isOpen onClose={() => setExpanded(null)} title={expandedSection.label} className="modal expense-dialog"><div className="modal-body"><div className="expense-category-section"><h4>Статьи расходов</h4>{renderAmounts(expandedSection.articles)}</div><div className="expense-category-section"><h4>Регионы</h4>{renderAmounts(expandedSection.regions)}</div><div className="expense-category-section"><h4>Подразделения</h4>{renderAmounts(groupSpending(expandedSection.docs, d => d.department?.name || 'Не указано', d => d.departmentId))}</div><div className="expense-category-section"><h4>По месяцам</h4>{renderAmounts(groupSpending(expandedSection.docs, d => documentDay(d).slice(0, 7)).sort((a, b) => a.name.localeCompare(b.name)))}</div><div className="expense-category-section"><h4>Документы</h4>{expandedSection.docs.map(doc => <button type="button" key={doc.id} className="expense-category-document" onClick={() => openDetail(doc)}><span>{documentTitle(doc)}</span><strong>{formatCurrency(requested(doc))}</strong><ArrowRight size={13} /></button>)}</div></div></DialogShell>}
    {detail && <DocumentDetailModal document={query.data?.find(d => d.id === detail.id) || detail} isOpen onClose={() => setDetail(null)} onSaved={() => { void query.refetch(); void ledgerQuery.refetch(); }} />}
  </div>;
}
