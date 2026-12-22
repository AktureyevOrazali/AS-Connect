import { LoadingSkeleton } from './LoadingSkeleton';
import { RefreshCw as ActionRefreshCwIcon, Save as ActionSaveIcon } from '../icons';
import { ActionButton } from './ActionButton';
import { useState } from 'react';
import { EmployeeWorkProfile } from './EmployeeWorkProfile';
import { EmployeeEnbekContracts } from './EmployeeEnbekContracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { peopleApi } from '../api/people';
import { timesheetApi } from '../api/timesheet';
import { useAuthStore } from '../store/auth';
import { DialogShell } from './DialogShell';
import { parseTimesheetRecord } from '../utils/timesheetRecord';
import { sumAttendanceDays, attendanceNeedsReview } from '../utils/attendance';
import { formatDate } from '../utils/format';
import { employeeDepartmentName } from '../utils/employeeDepartment';
import { TableExportButton } from './TableExportButton';
import '../styles/employee-profile-card.css';
import { attendanceSheets } from '../utils/attendanceExport';
import { roleNames } from '../hooks/useSelfProfile';

const currentMonth = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`; };
const duration = (minutes: number) => `${Math.floor(minutes / 60)} ч ${Math.round(minutes % 60)} мин`;

export function EmployeeCard({ personId, initialMonth, organizationId, onClose }: { personId: string; initialMonth?: string; organizationId?: string; onClose: () => void }) {
  const user = useAuthStore(state => state.user);
  const client = useQueryClient();
  const [month, setMonth] = useState(initialMonth || currentMonth());
  const selectMonth = (value: string) => { const selectedYear = Number(value.slice(0, 4)); if (/^\d{4}-(0[1-9]|1[0-2])$/.test(value) && selectedYear >= 1900 && selectedYear <= 2100) setMonth(value); };
  const [draft, setDraft] = useState<string | null>(null);
  const canEdit = ['ADMIN', 'DIRECTOR', 'DEPUTY', 'HR'].includes(user?.role || '');
  const personQuery = useQuery({ queryKey: ['employee-card', user?.id, personId, organizationId], queryFn: () => peopleApi.getById(personId, organizationId) });
  const person = personQuery.data;
  const employers = person?.contractEmployments ?? (organizationId ? [] : undefined);
  const showEmployerDepartments = !organizationId && Boolean(employers?.length);
  const employerNames = employers?.map(({ organization }) => organization.name).join(', ') ?? person?.department?.organization?.name;
  const department = person?.department;
  const departmentName = employeeDepartmentName(
    !organizationId || department?.organizationId === organizationId ? department?.name : undefined,
    '—',
  );
  const [year, monthNumber] = month.split('-').map(Number);
  const validMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && year >= 1900 && year <= 2100;
  const start = `${month}-01`;
  const end = `${month}-${new Date(year, monthNumber, 0).getDate()}`;
  const recordsQuery = useQuery({ queryKey: ['employee-records', user?.id, personId, month], queryFn: () => timesheetApi.getRecords({ personId, start, end }), enabled: validMonth });
  const attendanceQuery = useQuery({ queryKey: ['employee-attendance', user?.id, personId, month], queryFn: () => timesheetApi.getAttendanceReport({ personId, year, month: monthNumber }), enabled: validMonth });
  const records = (recordsQuery.data || []).map(parseTimesheetRecord);
  const days = attendanceQuery.data?.days || [];
  const totals = sumAttendanceDays(days);
  const hours = records.reduce((sum, record) => sum + (record.hours ?? 0), 0);
  const notes = records.filter(record => record.note).sort((a, b) => b.date.localeCompare(a.date));
  const save = useMutation({ mutationFn: () => peopleApi.updateNotes(personId, draft ?? person?.dossier?.notes ?? ''), onSuccess: async () => {
    await client.invalidateQueries({ queryKey: ['employee-card', user?.id, personId] });
    setDraft(null);
  } });
  return <DialogShell isOpen onClose={onClose} title="Карточка сотрудника" className="employee-card">
    {personQuery.isPending ? <LoadingSkeleton rows={4} label="Загрузка карточки" /> : personQuery.isError ? <div className="empty" role="alert">Не удалось загрузить сотрудника.<ActionButton icon={<ActionRefreshCwIcon size={18} />} type="button" className="btn btn-light" onClick={() => personQuery.refetch()}>Повторить</ActionButton></div> : person && <div className="employee-card-body">
      <div className="employee-profile">
        {person.photo ? <img src={person.photo} alt="" /> : <div className="employee-avatar">{person.name.split(' ').slice(0, 2).map(part => part[0]).join('')}</div>}
        <div className="employee-identity"><h2>{person.name}</h2>{!employers && person.position && <p>{person.position}</p>}</div>
        <span className={`employee-status${person.status === 'fired' ? ' is-inactive' : ''}`}>{person.status === 'fired' ? 'Уволен' : 'Активен'}</span>
      </div>
      <dl className="employee-details">
        <div className={showEmployerDepartments ? 'employee-employments' : undefined}>
          <dt>{employers ? 'Работодатели по договорам' : 'Организация'}</dt>
          <dd>{employers?.length
            ? employers.map(({ organization, positions, departments }) => <div className="employee-employment" key={organization.id}>
                <strong>{organization.name}</strong>
                {positions.length > 0 && <span>{positions.join(', ')}</span>}
                {showEmployerDepartments && <span className="employee-muted">Подразделение: {departments.join(', ') || '—'}</span>}
              </div>)
            : employerNames || '—'}</dd>
        </div>
        {!showEmployerDepartments && <div><dt>Подразделение</dt><dd>{departmentName}</dd></div>}
        <div><dt>ИИН</dt><dd>{person.iin || '—'}</dd></div>
        <div><dt>Номер карты</dt><dd>{person.cardNumber || '—'}</dd></div>
        <div><dt>Доступ в портал</dt><dd>{person.portal ? 'Есть' : 'Нет'}</dd></div>
        <div><dt>Роль в портале</dt><dd>{person.user ? roleNames[person.user.role] || person.user.role : 'Не назначена'}</dd></div>
        <div><dt>В справочнике с</dt><dd>{formatDate(person.createdAt)}</dd></div>
        {person.birthDate && <div><dt>Дата рождения</dt><dd>{person.birthDate.split('-').reverse().join('.')}</dd></div>}
      </dl>
      {!!person.enbekContracts?.length && <EmployeeEnbekContracts contracts={person.enbekContracts} />}
      <EmployeeWorkProfile personId={personId} onNavigate={onClose} />
      <section className="employee-attendance"><div className="employee-section-title"><h3>Табель</h3><div className="employee-period-actions"><label><input aria-label="Период статистики" type="month" min="1900-01" max="2100-12" value={month} onInput={event => selectMonth(event.currentTarget.value)} onChange={event => selectMonth(event.target.value)} /></label>
        <TableExportButton name={`${person.name}-${month}`} disabled={recordsQuery.isPending || recordsQuery.isError || attendanceQuery.isPending || attendanceQuery.isError || recordsQuery.isFetching || attendanceQuery.isFetching} sheets={[
          { name: 'Сводка сотрудника', description: `${person.name} · ${month}`, columns: ['Показатель', 'Значение'], rows: [['Сотрудник', person.name], ['Организация', department?.organization?.name], ['Подразделение', departmentName], ['Период', month], ['Зачтено, ч', hours], ['Рабочих дней', new Set(records.filter(r => (r.hours ?? 0) > 0).map(r => r.date)).size], ['Дней с опозданием', days.filter(d => (d.lateMin ?? 0) > 0).length], ['Дней на проверку', days.filter(attendanceNeedsReview).length], ['Опоздание, мин', totals.late], ['Ранний уход, мин', totals.early]] },
          { name: 'Записи табеля', description: `${person.name} · ${month}`, columns: ['Дата', 'Приход', 'Уход', 'Перерывы', 'Зачтено, ч', 'Примечание'], rows: records.map(r => [r.date, r.arrival, r.departure, r.breaks.map(b => `${b.start}–${b.end}`).join('; '), r.hours, r.note]) },
          ...attendanceSheets(days, `${person.name} · ${month}`),
        ]} /></div>
      </div>
      {recordsQuery.isPending || attendanceQuery.isPending ? <LoadingSkeleton rows={2} label="Загрузка статистики" /> : recordsQuery.isError || attendanceQuery.isError ? <p className="employee-muted" role="alert">Не удалось загрузить статистику. <button className="employee-name" type="button" onClick={() => { void recordsQuery.refetch(); void attendanceQuery.refetch(); }}>Повторить</button></p> : <>
        <div className="employee-summary-metrics">
          <div><strong>{hours.toLocaleString('ru', { maximumFractionDigits: 2 })}</strong><span>Зачтено часов</span></div>
          <div><strong>{new Set(records.filter(record => (record.hours ?? 0) > 0).map(record => record.date)).size}</strong><span>Рабочих дней</span></div>
          <div><strong>{days.filter(day => (day.lateMin ?? 0) > 0).length}</strong><span>Дней с опозданием</span></div>
          <div className={days.filter(attendanceNeedsReview).length ? 'needs-review' : undefined}><strong>{days.filter(attendanceNeedsReview).length}</strong><span>Дней для проверки</span></div>
        </div>
        <div className="employee-timing"><span>Опоздания <strong>{duration(totals.late)}</strong></span><span>Ранний уход <strong>{duration(totals.early)}</strong></span></div>
        {!records.length && !days.length && <p className="employee-muted">За этот месяц данных нет.</p>}
      </>}</section>
      <details className="employee-disclosure employee-notes"><summary>Примечания{(person.dossier?.notes || notes.length > 0) && <span className="employee-note-indicator" aria-label="Есть примечания" />}</summary>
      <div className="employee-notes-body">
      <div className="employee-section-title"><h3>О сотруднике</h3>{save.isSuccess && draft === null && <span role="status">Сохранено</span>}</div>
      {canEdit ? <><textarea aria-label="Примечания о сотруднике" rows={3} maxLength={10000} value={draft ?? person.dossier?.notes ?? ''} onChange={event => setDraft(event.target.value)} placeholder="Рабочие примечания" disabled={save.isPending} /><div className="employee-note-actions"><ActionButton icon={<ActionSaveIcon size={18} />} type="button" className="btn btn-primary" disabled={draft === null || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Сохранение…' : 'Сохранить'}</ActionButton></div>{save.isError && <p role="alert">Не удалось сохранить примечания. Текст сохранён в форме.</p>}</> : <p className="employee-note-text">{person.dossier?.notes || 'Примечаний пока нет.'}</p>}
      <h3>К табелю за месяц</h3>
      {recordsQuery.isError ? <p className="employee-muted">Примечания недоступны: табель не загружен.</p> : notes.length ? <ul className="employee-record-notes">{notes.map(record => <li key={record.id}><time>{formatDate(record.date)}</time><span>{record.note}</span></li>)}</ul> : <p className="employee-muted">Примечаний к записям нет.</p>}
      </div></details>
    </div>}
  </DialogShell>;
}
