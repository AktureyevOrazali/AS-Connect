import { TableScrollControls } from './TableScrollControls';
import { EmployeeName } from './EmployeeDirectory';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, ChevronRight } from '../icons';
import { sumTimesheet } from '../utils/timesheet';
import type { TimesheetSummaryNode, TimesheetRecord } from '../types';

interface Props { data: TimesheetSummaryNode[]; records: TimesheetRecord[]; year: number; month: number; revealEmployees?: boolean }
const DOW = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const hours = (value: number) => Number(value.toFixed(2)).toLocaleString('ru');
const marks: Record<string, string> = { vacation: 'О', отпуск: 'О', sick: 'Б', больничный: 'Б', trip: 'К', командировка: 'К', absence: 'НН', неявка: 'НН' };

export function TimesheetMarkGrid({ data, records, year, month, revealEmployees = false }: Props) {
  const scroll = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set(revealEmployees ? [] : data.flatMap(org => org.children.map(dept => `department:${dept.id}`))));
  const days = Array.from({ length: new Date(year, month, 0).getDate() }, (_, i) => {
    const d = i + 1, weekDay = new Date(year, month - 1, d).getDay();
    return { d, date: `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`, label: DOW[weekDay], weekend: weekDay === 0 || weekDay === 6 };
  });
  const times = useMemo(() => new Map(records.map(r => [`${r.personId}:${r.date.slice(0, 10)}`, r])), [records]);
  const toggle = (key: string) => setCollapsed(previous => { const next = new Set(previous); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  const totals = (node: TimesheetSummaryNode) => <><td>{node.totalDays}</td><td className="ts-total-hours">{hours(node.totalHours)}</td><td>{hours(node.normHours)}</td></>;
  const dayCells = (node: TimesheetSummaryNode, group = false) => days.map(day => {
    const info = node.days[day.date];
    const record = times.get(`${node.id}:${day.date}`);
    const mark = marks[(info?.type || '').toLowerCase()];
    let arrival = record?.arrival, departure = record?.departure;
    if (record?.comment && (!arrival || !departure)) try { const detail = JSON.parse(record.comment); arrival ||= detail.arrival; departure ||= detail.departure; } catch { /* Free-text note. */ }
    const title = group ? 'Сумма зачтённых часов' : `${day.date}${info?.absence ? '\n' + info.absence : ''}\nПриход: ${arrival || '—'}\nУход: ${departure || '—'}\nЗачтено часов: ${hours(info?.hours || 0)}`;
    return <td key={day.date} className={`ts-day-cell${day.weekend ? ' ts-weekend' : ''}`} title={title}>
      {!group && info?.absence && <span className="ts-day-mark" data-mark="О" aria-label={info.absence}>О</span>}
      {info?.hours ? <span className="ts-hours-badge">{hours(info.hours)}</span>
        : record?.source === 'hikcentral' && record.hours == null ? <span className="ts-attendance-review" title="Нет итоговых часов — проверьте проходы в разделе «Посещаемость»" aria-label="Нужно проверить проходы"><AlertTriangle size={14} /></span>
        : info?.absence ? null
        : !group && mark ? <span className="ts-day-mark" data-mark={mark}>{mark}</span>
        : !group && (info?.isWeekend || info?.isHoliday) ? <span className="ts-day-off">В</span>
        : null}
    </td>;
  });
  const render = (node: TimesheetSummaryNode, level: number): ReactNode => {
    const key = `${node.type}:${node.id}`, group = node.type !== 'person', open = !collapsed.has(key);
    return <tbody key={key} className={`ts-${node.type}`}>
      <tr className={group ? 'ts-group-row' : 'ts-person-row'}>
        <th scope="row" className="ts-name" style={{ paddingLeft: 12 + level * 16 }}>
          {group ? <button type="button" className="ts-group-toggle" aria-expanded={open} onClick={() => toggle(key)}><ChevronRight size={16} /><span>{node.name}</span></button> : <EmployeeName personId={node.id} name={node.name} month={`${year}-${String(month).padStart(2, '0')}`} />}
        </th>
        {dayCells(node, group)}{totals(node)}
      </tr>
    </tbody>;
  };
  const walk = (nodes: TimesheetSummaryNode[], level = 0): ReactNode[] => nodes.flatMap(node => {
    const key = `${node.type}:${node.id}`;
    const open = !collapsed.has(key);
    return [render(node, level), ...(open ? walk(node.children, level + 1) : []), ...(node.type !== 'person' && open ? [<tbody key={`${key}:total`}><tr className="ts-subtotal"><th className="ts-name" scope="row">Итого · {node.name}</th>{dayCells(node, true)}{totals(node)}</tr></tbody>] : [])];
  });
  const grand = sumTimesheet(data);
  return <div className="ts-unified">
    <div ref={scroll} className="ts-grid-scroll" tabIndex={0} role="region" aria-label="Табель по дням и итоги — прокрутка по горизонтали">
      <table className="ts-grid">
        <thead><tr><th className="ts-name" scope="col">Организация / сотрудник</th>{days.map(day => <th key={day.date} scope="col" className={day.weekend ? 'ts-weekend' : ''}>{day.d}<small>{day.label}</small></th>)}<th scope="col">Дни</th><th scope="col">Часы</th><th scope="col">Норма</th></tr></thead>
        {walk(data)}
        {!data.length && <tbody><tr><td colSpan={days.length + 4} className="empty">Нет сотрудников по выбранным фильтрам</td></tr></tbody>}
        <tfoot><tr><th className="ts-name" scope="row">Итого</th>{dayCells(grand, true)}{totals(grand)}</tr></tfoot>
      </table>
    </div>
    <div className="ts-table-summary"><strong>{hours(grand.totalHours)} ч</strong><span>{grand.totalDays} чел.-дн. · Норма {hours(grand.normHours)} ч</span><TableScrollControls target={scroll} /></div>
  </div>;
}
