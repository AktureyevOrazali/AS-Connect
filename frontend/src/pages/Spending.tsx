import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { documentsApi, type Document } from '../api/documents';
import { operationsApi } from '../api/operations';
import { useAuthStore } from '../store/auth';
import { DialogShell } from '../components/DialogShell';
import { ArrowRight, SlidersHorizontal } from '../icons';
import { DocumentDetailModal } from '../components/DocumentDetailModal';
import { TableExportButton } from '../components/TableExportButton';
import { documentSheets } from '../utils/documentExport';
import { documentTitle } from '../utils/documentSubjects';
import { portalDate } from '../utils/analytics';
import { formatCurrency, formatDate } from '../utils/format';
import { departmentSpending, documentDay, documentRegion, groupSpending, inPeriod, isApprovedSpending, money, periodOperations, requested, spendingArticles, spendingTrend, spendingTypes, tripCosts } from '../utils/spending';
import '../styles/spending.css';
import '../styles/spending-dashboard.css';

type SpendingType = keyof typeof spendingTypes;
export function SpendingPage() {
  const userId = useAuthStore(s => s.user?.id);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [department, setDepartment] = useState('');
  const [region, setRegion] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [expanded, setExpanded] = useState<SpendingType | null>(null);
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
  const renderAmounts = (rows: { name: string; amount: number }[], limit?: number) => (limit ? rows.slice(0, limit) : rows).map((row, index) => <div className="expense-category-row" key={`${row.name}-${index}`}><span>{row.name}</span><strong>{formatCurrency(row.amount)}</strong></div>);
  const trend = spendingTrend(filtered, to || portalDate());
  const trendMax = Math.max(1, ...trend.map(point => Object.values(point.amounts).reduce((sum, amount) => sum + amount, 0)));
  const chartArticles = (section: typeof sections[number]) => section.articles.length ? section.articles : section.type === 'TRIP' ? Object.values(tripCosts).map(name => ({ name, amount: 0 })) : [{ name: 'Без детализации', amount: 0 }];
  const factAmount = (value: number) => ledgerQuery.isPending ? '…' : ledgerQuery.isError ? '—' : formatCurrency(value);
  const expandedSection = sections.find(s => s.type === expanded);

  return <div className="spending-page expense-overview expense-separated">
    <header className="expense-heading page-controls">
      <div><p>{periodLabel} · Согласованные суммы документов. Фактические платежи — в финансовом учёте.</p></div>
      <div className="expense-controls"><button type="button" className={`expense-filter-button${filtersCount ? ' is-active' : ''}`} onClick={() => setFiltersOpen(true)}><SlidersHorizontal size={15} />Фильтры{filtersCount > 0 && <span>{filtersCount}</span>}</button><TableExportButton name="Согласованные расходы" disabled={query.isPending || query.isError || invalidPeriod} sheets={[{ name: 'По подразделениям', description: periodLabel, columns: ['Подразделение', 'Командировки, ₸', 'Служебные письма, ₸', 'Авансы, ₸', 'Всего согласовано, ₸', 'Документов'], rows: departments.map(row => [row.name, row.amounts.TRIP, row.amounts.LETTER, row.amounts.ADVANCE, row.amount, row.count]), columnFormats: ['text', 'money', 'money', 'money', 'money', 'integer'] }, ...documentSheets(filtered)]} /></div>
    </header>
    {invalidPeriod ? <div className="notice" role="alert">Проверьте порядок дат. <button className="link" onClick={() => setFiltersOpen(true)}>Изменить</button></div> : query.isPending ? <div className="empty" role="status">Загрузка…</div> : query.isError ? <div className="notice" role="alert">Не удалось загрузить документы. <button className="btn btn-light" onClick={() => void query.refetch()}>Повторить</button></div> : <>
      <div className="expense-dashboard-top">
        <section className="personal-card expense-company-summary" aria-label="Общие данные">
          <header><h3>Всего согласовано</h3><span>{filtered.length} док.</span></header>
          <strong className="expense-company-value">{formatCurrency(total)}</strong>
          <div className="expense-company-split">{sections.map(section => <div key={section.type}><span className={`expense-type-dot is-${section.type.toLowerCase()}`} /><span>{section.label}</span><strong>{formatCurrency(section.amount)}</strong></div>)}</div>
        </section>
        <section className="personal-card expense-trend-card" aria-label="Общая динамика расходов">
          <header><h3>Динамика согласованных сумм</h3><span>6 месяцев</span></header>
          <div className="expense-trend-chart" role="img" aria-label={`Согласованные суммы за шесть месяцев: ${trend.map(point => `${point.month}: ${formatCurrency(Object.values(point.amounts).reduce((sum, value) => sum + value, 0))}`).join('; ')}`}>
            {trend.map(point => <div className="expense-trend-column" key={point.month}><div className="expense-trend-bars"><small>{formatCurrency(Object.values(point.amounts).reduce((sum, value) => sum + value, 0))}</small>{Object.entries(spendingTypes).map(([type, label]) => <span key={type} className={`expense-trend-bar is-${type.toLowerCase()}`} style={{ height: `${point.amounts[type] / trendMax * 100}%` }} title={`${label}: ${formatCurrency(point.amounts[type])}`} />)}</div><span>{point.label}</span></div>)}
          </div>
          <div className="expense-trend-legend">{sections.map(section => <span key={section.type}><i className={`expense-type-dot is-${section.type.toLowerCase()}`} />{section.label}</span>)}</div>
        </section>
      </div>
      <div className="expense-category-grid" data-populated={sections.filter(section => section.docs.length).length} data-detailed={sections.some(section => section.articles.length >= 4)}>
      {sections.map(section => <section key={section.type} className={`personal-card expense-category-card expense-dashboard-category is-${section.type.toLowerCase()}`} aria-label={section.label} data-empty={!section.docs.length}>
        <header><h3><i className={`expense-type-dot is-${section.type.toLowerCase()}`} />{section.label}</h3><div className="expense-category-actions"><span>{section.docs.length} док.</span></div></header>
        <div className="expense-category-numbers"><strong>{formatCurrency(section.amount)}</strong><span>{total ? Math.round(section.amount / total * 100) : 0}% от общего</span></div>
        {section.docs.length ? <div className="expense-category-details">
        <div className="expense-category-section"><h4>По статьям</h4><div className="expense-article-chart">{chartArticles(section).slice(0, 6).map(row => <div className="expense-article-row" key={row.name}><span>{row.name}</span><div className="expense-article-track"><span style={{ width: `${section.amount ? Math.min(100, row.amount / section.amount * 100) : 0}%` }} /></div><strong>{formatCurrency(row.amount)}</strong></div>)}</div>{section.articles.length > 6 && <button type="button" className="expense-text-action" onClick={() => setExpanded(section.type)}>Все статьи<ArrowRight size={14} /></button>}</div>
        <div className="expense-category-section"><h4>По регионам</h4>{section.regions.length ? renderAmounts(section.regions, 3) : <div className="expense-region-placeholder"><span>Нет согласованных направлений</span><strong>—</strong></div>}{section.regions.length > 3 && <button type="button" className="expense-text-action" onClick={() => setExpanded(section.type)}>Все регионы<ArrowRight size={14} /></button>}</div>
        <div className="expense-category-section"><h4>По подразделениям</h4>{section.departments.length ? section.departments.map(row => <div className="expense-category-row" key={row.id}><span>{row.name}</span><strong>{formatCurrency(row.amount)}</strong></div>) : <div className="expense-region-placeholder"><span>Нет согласованных расходов</span><strong>—</strong></div>}</div>
        </div> : <p className="expense-category-no-data">Нет согласованных документов за выбранный период.</p>}
        {section.type === 'ADVANCE' && <div className="expense-advance-facts">{ledgerQuery.isError ? <button className="link" onClick={() => void ledgerQuery.refetch()}>Повторить загрузку операций</button> : [['Выдано', operations.issued], ['Расходы', operations.expenses], ['Возврат', operations.returned]].map(([label, value]) => <div key={label}><span>{label}</span><strong>{factAmount(Number(value))}</strong></div>)}</div>}
        <button type="button" className="expense-text-action expense-documents-action" aria-label={`Документы: ${section.label}`} onClick={() => setExpanded(section.type)}>Документы<ArrowRight size={14} /></button>
      </section>)}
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
