import { LoadingSkeleton } from './LoadingSkeleton';
import { CalendarDays as ActionCalendarDaysIcon, Save as ActionSaveIcon, X as ActionXIcon } from '../icons';
import { ActionButton } from './ActionButton';
import { EmployeeGroups, EmployeeName } from './EmployeeDirectory';
import { DialogShell } from './DialogShell';
import { useEffect, useMemo, useState } from 'react';
import { departmentsApi } from '../api/departments';
import { peopleApi } from '../api/people';
import { timesheetApi } from '../api/timesheet';
import type { Department, Person, ScheduleDay, TimesheetSettings } from '../types';

interface TimesheetMassFillModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
  year: number;
  month: number;
}

const WEEKDAY_KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function formatDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function defaultSchedule(): Record<string, ScheduleDay> {
  return {
    monday: { isWorking: true, hours: 7 },
    tuesday: { isWorking: true, hours: 7 },
    wednesday: { isWorking: true, hours: 7 },
    thursday: { isWorking: true, hours: 7 },
    friday: { isWorking: true, hours: 7 },
    saturday: { isWorking: false, hours: 0 },
    sunday: { isWorking: false, hours: 0 },
  };
}

export function TimesheetMassFillModal({
  isOpen,
  onClose,
  onSaved,
  year,
  month,
}: TimesheetMassFillModalProps) {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [settings, setSettings] = useState<TimesheetSettings | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingPeople, setLoadingPeople] = useState(false);
  const [error, setError] = useState('');

  const [selectedYear, setSelectedYear] = useState(year);
  const [selectedMonth, setSelectedMonth] = useState(month);
  const [departmentId, setDepartmentId] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [hours, setHours] = useState(7);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setSelectedYear(year);
    setSelectedMonth(month);
    setLoadingPeople(true);
    Promise.all([departmentsApi.getAll(), peopleApi.getAll()])
      .then(([d, p]) => { setDepartments(d); setPeople(p); })
      .catch(() => setError('Не удалось загрузить сотрудников. Закройте окно и попробуйте снова.'))
      .finally(() => setLoadingPeople(false));
    timesheetApi
      .getSettings({ year, month })
      .then((list) => setSettings(list[0] ?? null))
      .catch(() => setSettings(null));
  }, [isOpen, year, month]);

  const filteredPeople = useMemo(() => {
    if (!departmentId) return people;
    return people.filter((p) => p.departmentId === departmentId);
  }, [people, departmentId]);

  const schedule = useMemo(() => {
    const s = (settings?.schedule as Record<string, ScheduleDay> | undefined) ?? defaultSchedule();
    return { ...defaultSchedule(), ...s };
  }, [settings]);

  const holidays = useMemo(() => {
    const list = settings?.holidays as { date: string; name: string }[] | undefined;
    return new Set((list ?? []).map((h) => h.date));
  }, [settings]);

  const togglePerson = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleAll = () => {
    const ids = filteredPeople.map(person => person.id);
    setSelectedIds((prev) => (prev.length === ids.length ? [] : ids));
  };

  const handleSubmit = async () => {
    if (selectedIds.length === 0) {
      setError('Выберите хотя бы одного сотрудника');
      return;
    }
    const records: { personId: string; date: string; hours: number; type: string }[] = [];
    const totalDays = daysInMonth(selectedYear, selectedMonth);
    for (let day = 1; day <= totalDays; day++) {
      const d = new Date(selectedYear, selectedMonth - 1, day);
      const dateStr = formatDate(selectedYear, selectedMonth, day);
      if (holidays.has(dateStr)) continue;
      const key = WEEKDAY_KEYS[d.getDay() === 0 ? 6 : d.getDay() - 1];
      const dayCfg = schedule[key];
      if (!dayCfg?.isWorking) continue;
      const dayHours = dayCfg.hours || hours;
      for (const personId of selectedIds) {
        records.push({ personId, date: dateStr, hours: dayHours, type: 'work' });
      }
    }
    if (records.length === 0) {
      setError('Нет рабочих дней для заполнения');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await timesheetApi.createBulkRecords(records);
      onSaved();
      onClose();
      setSelectedIds([]);
      setDepartmentId('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Ошибка массового заполнения');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <DialogShell isOpen={isOpen} onClose={onClose} title={<><h3>Заполнить месяц</h3></>} className="modal" style={{ maxWidth: 560 }}>
        <div className="modal-body">
          {error && (
            <div
              className="notice"
              style={{
                marginBottom: '14px',
                background: 'var(--danger-soft)',
                color: 'var(--danger)',
              }}
            >
              {error}
            </div>
          )}
          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="timesheetmassfillmodal-field-1">Год</label>
              <input id="timesheetmassfillmodal-field-1"
                type="number"
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
              />
            </div>
            <div className="form-group">
              <label htmlFor="timesheetmassfillmodal-field-2">Месяц</label>
              <select id="timesheetmassfillmodal-field-2"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    {m.toString().padStart(2, '0')}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="timesheetmassfillmodal-field-3">Подразделение (фильтр)</label>
              <select id="timesheetmassfillmodal-field-3" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                <option value="">Все подразделения</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="timesheetmassfillmodal-field-4">Часов по умолчанию</label>
              <input id="timesheetmassfillmodal-field-4"
                type="number"
                min={0}
                max={7}
                step={0.5}
                value={hours}
                onChange={(e) => setHours(Number(e.target.value))}
              />
            </div>
            <div className="form-group full">
              <label>
                Сотрудники ({selectedIds.length}/{filteredPeople.length})
              </label>
              <div
                style={{
                  maxHeight: 240,
                  overflow: 'auto',
                  border: '1px solid var(--line)',
                  borderRadius: 12,
                  padding: 10,
                }}
              >
                <label style={{ display: 'flex', gap: 8, marginBottom: 8, fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={
                      filteredPeople.length > 0 &&
                      selectedIds.length === filteredPeople.length
                    }
                    onChange={toggleAll}
                  />
                  Выбрать всех
                </label>
                <EmployeeGroups items={filteredPeople}>{person => <div className="employee-check-row" key={person.id}>
                  <input type="checkbox" aria-label={`Выбрать: ${person.name}`} checked={selectedIds.includes(person.id)} onChange={() => togglePerson(person.id)} />
                  <EmployeeName personId={person.id} name={person.name} />
                </div>}</EmployeeGroups>
                {filteredPeople.length === 0 && (
                  loadingPeople ? <LoadingSkeleton rows={3} label="Загрузка сотрудников" />
                    : <div role="status" style={{ color: 'var(--muted)' }}>Нет сотрудников</div>
                )}
              </div>
            </div>
          </div>
        </div>
        <div className="modal-foot">
          <ActionButton icon={<ActionXIcon size={18} />} type="button" className="btn btn-light" onClick={onClose}>
            Отмена
          </ActionButton>
          <ActionButton icon={loading ? (<ActionSaveIcon size={18} />) : (<ActionCalendarDaysIcon size={18} />)} type="button" className="btn btn-primary" onClick={handleSubmit} disabled={loading || loadingPeople || selectedIds.length === 0}>
            {loading ? 'Сохранение...' : 'Заполнить'}
          </ActionButton>
        </div>
      </DialogShell>
  );
}
