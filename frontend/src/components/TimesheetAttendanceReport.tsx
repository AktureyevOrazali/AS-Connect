import { TableScrollControls } from './TableScrollControls';
import { EmployeeName } from './EmployeeDirectory';
import { groupAttendanceDays, sumAttendanceDays, filterAttendanceDays, attendanceIsCritical as critical, attendanceHasDeviations as deviations, attendanceNeedsReview as review, type AttendanceGroup, type AttendanceFilter } from '../utils/attendance';
import { Fragment, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronRight, Clock } from '../icons';
import { DialogShell } from './DialogShell';
import type { AttendanceDay, AttendanceReport } from '../types/attendance';
import { formatDate } from '../utils/format';
import { PillGlide } from './PillGlide';

function attendanceDuration(value: number | null): string {
  if (value === null) return '—';
  const minutes = Math.max(0, Math.round(value));
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
}
const clock = (value: string | null) => value?.slice(0, 5) || '—';
function Status({ day }: { day: AttendanceDay }) {
  const level = critical(day) ? 'critical' : review(day) || deviations(day) ? 'warning' : day.status === 'in_progress' ? 'pending' : 'ok';
  const label = critical(day) ? review(day) ? 'Отклонение · проверьте проходы' : 'Критическое отклонение' : review(day) ? 'Нужна проверка' : deviations(day) ? 'Отклонение' : day.status === 'in_progress' ? 'День продолжается' : 'Без отклонений';
  return <span className={`attendance-status attendance-${level}`} title={day.flags.map(flag => flag.label).join('\n')}>{level === 'ok' ? <CheckCircle2 size={15} /> : level === 'pending' ? <Clock size={15} /> : <AlertTriangle size={15} />}{label}</span>;
}
export function TimesheetAttendanceReport({ data, search = '', filter, onFilterChange }: { data: AttendanceReport; search?: string; filter: AttendanceFilter; onFilterChange: (filter: AttendanceFilter) => void }) {
  const scroll = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<AttendanceDay | null>(null);
  const [toggled, setToggled] = useState<Set<string>>(() => new Set());
  const base = useMemo(() => data.days.filter(day => `${day.personName} ${day.departmentName} ${day.organizationName}`.toLocaleLowerCase('ru').includes(search.trim().toLocaleLowerCase('ru'))), [data, search]);
  const counts = { all: base.length, deviations: base.filter(deviations).length, critical: base.filter(critical).length, review: base.filter(review).length };
  const rows = filterAttendanceDays(base, '', filter);
  const totals = sumAttendanceDays(rows);
  const groups = groupAttendanceDays(rows);
  const toggle = (key: string) => setToggled(previous => { const next = new Set(previous); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  const dayRow = (day: AttendanceDay) => <tr key={`${day.personId}:${day.date}`} className="attendance-day-row">
    <td><button type="button" className="attendance-person-button" aria-label={`Подробнее: ${day.personName}, ${formatDate(day.date)}`} onClick={() => setSelected(day)}>{formatDate(day.date)}</button></td>
    <td>{clock(day.firstEntry)}</td><td>{clock(day.lastExit)}</td><td className="attendance-number">{attendanceDuration(day.workedMin)}</td><td>{attendanceDuration(day.lunchMin)}</td><td>{attendanceDuration(day.breakMin)}</td><td className={(day.lateMin ?? 0) > 0 ? 'attendance-alert-value' : ''}>{attendanceDuration(day.lateMin)}</td><td className={day.earlyLeaveMin ? 'attendance-alert-value' : ''}>{attendanceDuration(day.earlyLeaveMin)}</td><td><Status day={day} /></td>
  </tr>;
  const renderGroup = (group: AttendanceGroup) => {
    const expanded = group.kind === 'person' ? toggled.has(group.key) : !toggled.has(group.key);
    const sum = sumAttendanceDays(group.days);
    const criticalDays = group.days.filter(critical).length, reviewDays = group.days.filter(review).length;
    const label = criticalDays ? `${criticalDays} критических дней` : reviewDays ? `${reviewDays} дней для проверки` : group.days.some(deviations) ? 'Есть отклонения' : 'Без отклонений';
    return <Fragment key={group.key}>
      <tr className={`attendance-group-row attendance-group-${group.kind}`}>
        <th scope="row"><div className="employee-attendance-heading"><button type="button" className="ts-group-toggle" aria-label={group.kind === 'person' ? `Дни сотрудника: ${group.name}` : undefined} aria-expanded={expanded} onClick={() => toggle(group.key)}><ChevronRight size={15} />{group.kind !== 'person' && <span>{group.name}</span>}</button>{group.kind === 'person' && <EmployeeName personId={group.days[0]?.personId} name={group.name} month={`${data.year}-${String(data.month).padStart(2, '0')}`} />}</div><small>{group.kind === 'person' ? `${group.days.length} дней · ${sum.valid} рассчитано` : `${new Set(group.days.map(day => day.personId)).size} сотрудников · ${sum.valid} рассчитанных дней`}</small></th>
        <td>—</td><td>—</td><td className="attendance-number">{sum.valid ? attendanceDuration(sum.worked) : '—'}</td><td>{attendanceDuration(sum.lunch)}</td><td>{attendanceDuration(sum.breaks)}</td><td className={sum.late ? 'attendance-alert-value' : ''}>{attendanceDuration(sum.late)}</td><td className={sum.early ? 'attendance-alert-value' : ''}>{attendanceDuration(sum.early)}</td><td><span className={`attendance-status attendance-${criticalDays ? 'critical' : reviewDays || group.days.some(deviations) ? 'warning' : 'ok'}`}>{label}</span></td>
      </tr>
      {expanded && (group.kind === 'person' ? group.days.map(dayRow) : group.children.map(renderGroup))}
    </Fragment>;
  };
  const employeeDays = selected ? data.days.filter(day => day.personId === selected.personId) : [];
  const employeeMinutes = employeeDays.reduce((sum, day) => sum + (day.workedMin || 0), 0);
  return <section className="attendance-report">
    <PillGlide className="attendance-filter-bar" role="group" aria-label="Отбор посещаемости">
      {([{ key: 'all', label: 'Все дни' }, { key: 'deviations', label: 'Отклонения' }, { key: 'critical', label: 'Критические' }, { key: 'review', label: 'Нужна проверка' }] as const).map(item => <button type="button" key={item.key} aria-pressed={filter === item.key} className={filter === item.key ? 'active' : ''} onClick={() => onFilterChange(item.key)}>{item.label}<span>{counts[item.key]}</span></button>)}
    </PillGlide>
    <div ref={scroll} className="attendance-table-wrap table-wrap" tabIndex={0} role="region" aria-label="Посещаемость — прокрутка таблицы">
      <table className="attendance-table">
        <thead><tr><th>Организация / сотрудник / дата</th><th>Первый вход</th><th>Последний выход</th><th>Рабочее время</th><th>Обед по проходам</th><th>Перерывы</th><th>Опоздание</th><th>Ранний уход</th><th>Статус</th></tr></thead>
        <tbody>{groups.map(renderGroup)}{!rows.length && <tr><td colSpan={9} className="empty">Нет дней по выбранным условиям</td></tr>}</tbody>
        <tfoot><tr><th>Итого · {totals.valid} рассчитанных дней</th><td /><td /><td>{attendanceDuration(totals.worked)}</td><td>{attendanceDuration(totals.lunch)}</td><td>{attendanceDuration(totals.breaks)}</td><td>{attendanceDuration(totals.late)}</td><td>{attendanceDuration(totals.early)}</td><td /></tr></tfoot>
      </table>
    </div>
    <div className="ts-table-summary"><strong>Итого: {attendanceDuration(totals.worked)}</strong><span>{totals.valid} рассчитанных дней<span className="ts-summary-extra"> · Перерывы {attendanceDuration(totals.breaks)} · Опоздания {attendanceDuration(totals.late)}</span></span><TableScrollControls target={scroll} /></div>
    <DialogShell isOpen={Boolean(selected)} onClose={() => setSelected(null)} title={<h3>Посещаемость · {selected?.personName}</h3>} className="modal-lg">
      {selected && <div className="modal-body attendance-detail">
        <div className="attendance-detail-head"><label>День<select aria-label="День посещаемости" value={selected.date} onChange={event => setSelected(employeeDays.find(day => day.date === event.target.value) || selected)}>{employeeDays.map(day => <option key={day.date} value={day.date}>{formatDate(day.date)}</option>)}</select></label><Status day={selected} /></div>
        <p className="attendance-policy">{selected.organizationName} · {selected.departmentName} · {selected.isWorking ? 'Рабочий день' : 'Выходной / праздник'}</p>
        <div className="attendance-metrics"><div><span>Вход / выход</span><strong>{clock(selected.firstEntry)} — {clock(selected.lastExit)}</strong></div><div><span>Рабочее время</span><strong>{attendanceDuration(selected.workedMin)}</strong></div><div><span>Обед по проходам / перерывы</span><strong>{attendanceDuration(selected.lunchMin)} / {attendanceDuration(selected.breakMin)}</strong></div><div><span>За месяц, рассчитано</span><strong>{attendanceDuration(employeeMinutes)}</strong></div><div><span>Присутствие в рабочем окне</span><strong>{attendanceDuration(selected.presenceMin)}</strong></div><div><span>Присутствие вне графика</span><strong>{attendanceDuration(selected.overtimeMin)}</strong></div></div>
        {selected.flags.length > 0 && <ul className="attendance-flags">{selected.flags.map(flag => <li key={flag.code} className={`attendance-flag-${flag.severity}`}>{flag.label}</li>)}</ul>}
        <h4>Отсутствия в течение дня</h4>
        {selected.intervals.length ? <div className="table-wrap"><table><thead><tr><th>Выход → вход</th><th>Тип</th><th>Ранний выход на обед</th><th>Обед</th><th>Перерыв</th></tr></thead><tbody>{selected.intervals.map((interval, i) => <tr key={i}><td>{clock(interval.exitTime)} → {interval.ongoing ? 'ещё не вернулся' : clock(interval.entryTime)}</td><td>{interval.kind === 'lunch' ? 'Обед' : interval.kind === 'early_lunch' ? 'Ранний выход на обед' : interval.kind === 'outside' ? 'Вне графика' : 'Перерыв'}</td><td>{attendanceDuration(interval.earlyLunchMin ?? 0)}</td><td>{attendanceDuration(interval.lunchMin)}</td><td>{attendanceDuration(interval.breakMin)}</td></tr>)}</tbody></table></div> : <p className="attendance-policy">{selected.status === 'review' ? 'Перерывы нельзя достоверно рассчитать — проверьте проходы.' : 'Промежуточных выходов нет.'}</p>}
        <h4>Журнал проходов</h4>
        {selected.events.length ? <ol className="attendance-timeline">{selected.events.map((event, i) => <li key={`${event.time}:${i}`}><time>{event.time}</time><span>{event.direction === 'entry' ? 'Вход' : event.direction === 'exit' ? 'Выход' : 'Направление неизвестно'}</span><small>{event.device || ''}</small></li>)}</ol> : <p className="attendance-policy">Полного журнала нет. Первый / последний сохранённый проход: {clock(selected.firstPass)} / {clock(selected.lastPass)}.</p>}
      </div>}
    </DialogShell>
  </section>;
}
