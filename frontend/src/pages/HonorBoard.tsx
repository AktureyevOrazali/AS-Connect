import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { PillGlide } from '../components/PillGlide';
import { SearchExpand } from "../components/SearchExpand";
import { contentLayout } from '../utils/contentLayout';
import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { Award, Medal, Plus, SlidersHorizontal, Pencil, Trash2, ArrowUpRight, Info } from '../icons';
import { honorsApi, type HonorNomination } from '../api/honors';
import { DialogShell } from '../components/DialogShell';
import { EmptyState } from '../components/EmptyState';
import { useFeedback } from '../components/feedback';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import './HonorBoard.css';

function currentMonth() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Qyzylorda', year: 'numeric', month: '2-digit' }).formatToParts(new Date());
  return `${parts.find(p => p.type === 'year')!.value}-${parts.find(p => p.type === 'month')!.value}`;
}
function monthLabel(month: string) {
  return new Date(`${month}-01T12:00:00`).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }).replace(' г.', '');
}
function initials(name: string) { return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join(''); }
function errorMessage(error: unknown) {
  const message: unknown = isAxiosError(error) ? error.response?.data?.message : undefined;
  return typeof message === 'string' ? message : 'Не удалось сохранить изменения. Попробуйте ещё раз.';
}

export function HonorBoardPage() {
  const [month, setMonth] = useState(currentMonth);
  const [department, setDepartment] = useState('');
  const [tab, setTab] = useState<'board' | 'manage'>('board');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selected, setSelected] = useState<HonorNomination | null>(null);
  const [editor, setEditor] = useState<HonorNomination | 'new' | null>(null);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [removing, setRemoving] = useState(false);
  const client = useQueryClient();
  const feedback = useFeedback();
  const board = useQuery({ queryKey: ['honors', month, department], queryFn: () => honorsApi.board(month, department) });
  const nominations = useQuery({ queryKey: ['honor-nominations', month], queryFn: () => honorsApi.nominations(month), enabled: tab === 'manage' && !!board.data?.canNominate });
  const refresh = async () => { await Promise.all([client.invalidateQueries({ queryKey: ['honors'] }), client.invalidateQueries({ queryKey: ['honor-nominations'] }), client.invalidateQueries({ queryKey: ['honor-candidates'] })]); };
  const remove = async (item: HonorNomination) => {
    if (!await feedback.confirm(`Убрать ${item.employeeName} с доски почёта за ${monthLabel(item.month)}?`, { confirmLabel: 'Убрать' })) return;
    setRemoving(true); setActionError('');
    try { await honorsApi.remove(item.id); setSelected(null); setNotice('Назначение удалено. Рейтинг обновлён.'); await refresh(); }
    catch (error) { setActionError(errorMessage(error)); }
    finally { setRemoving(false); }
  };
  const data = board.data;
  const list = tab === 'manage' ? nominations.data || [] : data?.items || [];

  return <div className="honor-page" {...contentLayout((tab === 'manage' ? nominations.data?.length : data?.items.length) || 0, 'cards')}>
    <header className="honor-header page-controls"><div className="honor-heading"><p className="honor-period">{monthLabel(month)} · {tab === 'manage' ? 'Управление назначениями' : department ? data?.departments.find(d => d.departmentId === department)?.departmentName || 'Подразделение' : 'Все подразделения'}{data && ` · ${tab === 'manage' ? nominations.data?.length || 0 : data.items.length} ${tab === 'manage' ? 'назначений' : 'из 10 мест'}`}</p></div><div className="honor-header-actions"><button type="button" className={`btn btn-light honor-filter-button${department || month !== currentMonth() || tab === 'manage' ? ' is-filtered' : ''}`} aria-label="Фильтры" title="Месяц, подразделение и вид списка" onClick={() => setFiltersOpen(true)}><SlidersHorizontal size={17} /><span>Фильтры</span></button>{data?.canNominate && <button type="button" className="btn btn-primary honor-add-button" aria-label="Назначить сотрудника" title="Назначить сотрудника" onClick={() => setEditor('new')}><Plus size={19} /></button>}</div></header>
    {notice && <div className="notice" role="status">{notice}</div>}
    {actionError && <div className="notice" role="alert">{actionError}</div>}
    <section className="honor-results" aria-busy={board.isPending || (tab === 'manage' && nominations.isPending)}>
      {board.isError || (tab === 'manage' && nominations.isError) ? <div className="empty" role="alert">Не удалось загрузить доску почёта. <button className="link" onClick={() => { void board.refetch(); if (tab === 'manage') void nominations.refetch(); }}>Повторить</button></div>
        : board.isPending || (tab === 'manage' && nominations.isPending) ? <LoadingSkeleton variant="cards" rows={3} label="Загрузка достижений команды" />
        : !(tab === 'manage' ? nominations.data?.length : data?.items.length) ? <EmptyState title={tab === 'manage' ? 'Назначений пока нет' : 'Здесь будут лучшие сотрудники месяца'} description={department ? 'В этом подразделении ещё нет назначений за выбранный месяц.' : 'Руководители назначают сотрудников и рассказывают об их достижениях. Первые десять появятся на доске почёта.'} action={data?.canNominate ? <button className="btn btn-primary" onClick={() => setEditor('new')}><Plus size={16} /> Назначить сотрудника</button> : undefined} />
        : <>
          {list.length > 0 && <div className={`honor-list${tab === 'board' ? ' honor-list-board' : ''}`}>{list.map(item => <div className={`honor-row${tab === 'board' && item.rank && item.rank <= 3 ? ` honor-row-leader honor-row-leader-${item.rank}` : ''}`} key={item.id}><span className="honor-row-rank">{tab === 'board' && item.rank && item.rank <= 3 ? <Medal size={18} aria-label={`${item.rank} место`} /> : item.rank ? String(item.rank).padStart(2, '0') : <Award size={18} />}</span><button className="honor-row-person" onClick={() => setSelected(item)}><span className="honor-small-avatar">{initials(item.employeeName)}</span><span><strong>{item.employeeName}</strong><small>{item.position || 'Сотрудник'} · {item.departmentName}</small></span></button><p className="honor-row-reason">{item.reason}</p><span className="honor-row-score"><strong>{item.score}</strong><small>баллов</small></span>{tab === 'manage' && item.canManage ? <button className="ui-icon-button" aria-label={`Редактировать назначение: ${item.employeeName}`} onClick={() => setEditor(item)}><Pencil size={16} /></button> : <button className="ui-icon-button" aria-label={`Достижения: ${item.employeeName}`} onClick={() => setSelected(item)}><ArrowUpRight size={18} /></button>}</div>)}</div>}
        </>}
    </section>
    <details className="honor-explainer"><summary><Info size={15} /> Как формируется рейтинг</summary><p>Руководители назначают сотрудников своих подразделений и оценивают их вклад от 1 до 100. В топ попадают десять сотрудников с наибольшей оценкой{department ? ' выбранного подразделения' : ''}. При равных баллах выше более раннее назначение. История сохраняется по месяцам.</p></details>
    <DialogShell isOpen={!!selected} onClose={() => { if (!removing) setSelected(null); }} title="За что мы благодарим">
      {selected && <div className="honor-detail"><span className="honor-detail-tag"><Award size={16} /> {monthLabel(selected.month)} · {selected.score} баллов</span><h3>{selected.employeeName}</h3><p className="honor-subtitle">{selected.position || 'Сотрудник'} · {selected.departmentName}</p><blockquote>{selected.reason}</blockquote><p className="honor-subtitle">Назначил(а): {selected.nominatorName}</p>{actionError && <p role="alert">{actionError}</p>}{selected.canManage && <div className="honor-form-actions"><button className="btn btn-light" disabled={removing} onClick={() => { setEditor(selected); setSelected(null); }}><Pencil size={16} /> Редактировать</button><button className="btn btn-light" disabled={removing} onClick={() => void remove(selected)}><Trash2 size={16} /> {removing ? 'Удаление…' : 'Убрать с доски'}</button></div>}</div>}
    </DialogShell>
    {filtersOpen && <HonorFilters month={month} department={department} tab={tab} canNominate={!!data?.canNominate} onClose={() => setFiltersOpen(false)} onApply={(nextMonth, nextDepartment, nextTab) => { setMonth(nextMonth); setDepartment(nextDepartment); setTab(nextTab); setNotice(''); setActionError(''); setFiltersOpen(false); }} />}
    {editor && <NominationEditor key={editor === 'new' ? `${month}-new` : editor.id} month={month} item={editor === 'new' ? null : editor} onClose={() => setEditor(null)} onSaved={async () => { setEditor(null); setNotice('Назначение сохранено. Рейтинг обновлён.'); await refresh(); }} />}
  </div>;
}

function HonorFilters({ month, department, tab, canNominate, onClose, onApply }: { month: string; department: string; tab: 'board' | 'manage'; canNominate: boolean; onClose: () => void; onApply: (month: string, department: string, tab: 'board' | 'manage') => void }) {
  const [period, setPeriod] = useState(month);
  const [departmentId, setDepartmentId] = useState(department);
  const [view, setView] = useState(tab);
  const options = useQuery({ queryKey: ['honors', period, ''], queryFn: () => honorsApi.board(period, ''), enabled: /^\d{4}-(0[1-9]|1[0-2])$/.test(period) && period >= '2000-01' && period <= currentMonth() });
  return <DialogShell isOpen onClose={onClose} title="Фильтры доски почёта"><form className="honor-form" onSubmit={event => { event.preventDefault(); onApply(period, view === 'manage' ? '' : departmentId, view); }}>
    <label>Месяц<input aria-label="Месяц доски почёта" type="month" required min="2000-01" max={currentMonth()} value={period} onChange={event => { setPeriod(event.target.value); setDepartmentId(''); }} /></label>
    <label>Подразделение<select aria-label="Подразделение" value={departmentId} disabled={view === 'manage' || options.isPending || options.isError} onChange={event => setDepartmentId(event.target.value)}><option value="">Все подразделения</option>{options.data?.departments.filter(d => d.departmentId).map(d => <option key={d.departmentId} value={d.departmentId!}>{d.departmentName}</option>)}</select></label>
    {options.isError && <p role="alert">Не удалось загрузить подразделения. <button type="button" className="link" onClick={() => void options.refetch()}>Повторить</button></p>}
    {canNominate && <PillGlide className="honor-view-select" role="group" aria-label="Вид списка">
      <button type="button" className="btn btn-light" aria-pressed={view === 'board'} onClick={() => setView('board')}>Топ‑10 сотрудников</button>
      <button type="button" className="btn btn-light" aria-pressed={view === 'manage'} onClick={() => setView('manage')}>Управление назначениями</button>
    </PillGlide>}
    <div className="honor-form-actions"><button type="button" className="btn btn-light" onClick={() => { setPeriod(currentMonth()); setDepartmentId(''); setView('board'); }}>Сбросить</button><button type="submit" className="btn btn-primary">Применить</button></div>
  </form></DialogShell>;
}

function NominationEditor({ month, item, onClose, onSaved }: { month: string; item: HonorNomination | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [personId, setPersonId] = useState('');
  const [score, setScore] = useState(item ? String(item.score) : '');
  const [reason, setReason] = useState(item?.reason || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const candidates = useQuery({ queryKey: ['honor-candidates', month, debouncedSearch], queryFn: () => honorsApi.candidates(month, debouncedSearch), enabled: !item });
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true); setError('');
    try {
      const assessment = { score: Number(score), reason: reason.trim() };
      if (item) await honorsApi.update(item.id, assessment);
      else await honorsApi.create({ ...assessment, month, personId });
      await onSaved();
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setSaving(false); }
  };
  return <DialogShell isOpen onClose={() => { if (!saving) onClose(); }} title={item ? 'Редактировать назначение' : 'Назначить сотрудника'}><form className="honor-form" onSubmit={event => void submit(event)}><p className="honor-subtitle">{monthLabel(item?.month || month)} · {item ? item.employeeName : 'Отметьте вклад сотрудника в работу команды.'}</p>
    {!item && <><div className="honor-search"><span>Поиск сотрудника</span><SearchExpand fill aria-label="Поиск сотрудника" value={search} maxLength={100} onValueChange={nextValue => { setSearch(nextValue); setPersonId(''); }} placeholder="Введите имя или фамилию" /></div><label>Сотрудник<select aria-label="Сотрудник" required value={personId} onChange={e => setPersonId(e.target.value)} disabled={candidates.isPending || candidates.isError}><option value="">{candidates.isPending ? 'Загрузка…' : 'Выберите сотрудника'}</option>{candidates.data?.map(person => <option key={person.id} value={person.id}>{person.name} · {person.department?.name || 'Без подразделения'}</option>)}</select></label>{candidates.isError ? <p role="alert">Не удалось загрузить сотрудников. <button type="button" className="link" onClick={() => void candidates.refetch()}>Повторить</button></p> : <p className="honor-field-help">{candidates.data?.length === 0 ? 'Сотрудники не найдены: уточните поиск. Уже назначенные за этот месяц не показываются.' : 'Показаны до 50 сотрудников ваших подразделений. Для поиска остальных введите фамилию.'}</p>}</>}
    <label>Оценка вклада<input type="number" min={1} max={100} step={1} required placeholder="От 1 до 100" value={score} onChange={e => setScore(e.target.value)} /></label><label>За какие достижения?<textarea required minLength={10} maxLength={1000} rows={4} value={reason} onChange={e => setReason(e.target.value)} placeholder="Расскажите о конкретном результате, инициативе или помощи команде" /></label><span className="honor-field-help">От 10 до 1000 символов · {reason.trim().length}/1000</span>{error && <div className="notice" role="alert">{error}</div>}<div className="honor-form-actions"><button type="button" className="btn btn-light" disabled={saving} onClick={onClose}>Отмена</button><button type="submit" className="btn btn-primary" disabled={saving || (!item && !personId) || reason.trim().length < 10}>{saving ? 'Сохранение…' : item ? 'Сохранить' : 'Назначить сотрудника'}</button></div>
  </form></DialogShell>;
}
