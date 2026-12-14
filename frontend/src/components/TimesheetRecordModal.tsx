import { Plus as ActionPlusIcon, Save as ActionSaveIcon, Trash2 as ActionTrash2Icon, X as ActionXIcon } from '../icons';
import { ActionButton } from './ActionButton';
import { EmployeeOptions } from './EmployeeDirectory';
import { DialogShell } from './DialogShell';
import { useEffect, useMemo, useState } from 'react';
import { departmentsApi } from '../api/departments';
import { peopleApi } from '../api/people';
import { timesheetApi } from '../api/timesheet';
import { useQuery } from '@tanstack/react-query';
import { planningApi, type DayPlan } from '../api/planning';
import { useAuthStore } from '../store/auth';
import type { Department, Person } from '../types';

export type TimesheetRecordModalMode = 'arrival' | 'departure' | 'break';

interface TimesheetRecordModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
  mode?: TimesheetRecordModalMode;
}

interface BreakEntry {
  start: string;
  end: string;
  reason: string;
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function parseTime(value?: string) {
  if (!value) return null;
  const [h, m] = value.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

function buildComment(
  arrival: string,
  departure: string,
  breaks: BreakEntry[],
  note: string,
): string {
  return JSON.stringify({ arrival, departure, breaks, note });
}

function computeHours(arrival: string, departure: string, plan?: DayPlan): number | undefined {
  const start = parseTime(arrival), end = parseTime(departure);
  if (start == null || end == null || end <= start) return undefined;
  return Math.max(0, (plan ? plan.isWorking ? plan.creditHours : 0 : 7) - (Math.max(0, start - (plan ? parseTime(plan.workStart)! : 540)) + Math.max(0, (plan ? parseTime(plan.workEnd)! : 1080) - end)) / 60);
}

export function TimesheetRecordModal({
  isOpen,
  onClose,
  onSaved,
  mode = 'arrival',
}: TimesheetRecordModalProps) {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [departmentId, setDepartmentId] = useState('');
  const [personId, setPersonId] = useState('');
  const [date, setDate] = useState(todayStr());
  const [arrival, setArrival] = useState(mode === 'arrival' ? '09:00' : '');
  const [departure, setDeparture] = useState(mode === 'departure' ? '18:00' : '');
  const [breaks, setBreaks] = useState<BreakEntry[]>(
    mode === 'break' ? [{ start: '13:00', end: '14:00', reason: 'Обед' }] : [],
  );
  const [note, setNote] = useState('');
  const [hours, setHours] = useState<number | ''>('');
  const [hoursManual, setHoursManual] = useState(false);
  const userId = useAuthStore(s => s.user?.id);
  const plans = useQuery({ queryKey: ['work-schedules', userId, date.slice(0, 7)], queryFn: () => planningApi.schedules(date.slice(0, 7)), enabled: isOpen && !!date });
  const plan = plans.data?.plans.find(p => p.personId === personId && p.date.slice(0, 10) === date);
  const maxHours = plan?.isWorking ? plan.creditHours : 7;

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    departmentsApi.getAll().then(setDepartments);
    peopleApi.getAll().then(setPeople);
  }, [isOpen]);

  useEffect(() => {
    if (hoursManual) return;
    const computed = computeHours(arrival, departure, plan);
    setHours(computed === undefined ? '' : Number(computed.toFixed(1)));
  }, [arrival, departure, breaks, hoursManual, plan]);

  const filteredPeople = useMemo(() => {
    if (!departmentId) return people;
    return people.filter((p) => p.departmentId === departmentId);
  }, [people, departmentId]);

  useEffect(() => {
    if (departmentId && filteredPeople.length > 0 && !filteredPeople.find((p) => p.id === personId)) {
      setPersonId(filteredPeople[0].id);
    }
  }, [departmentId, filteredPeople, personId]);

  const title =
    mode === 'arrival'
      ? 'Отметить приход'
      : mode === 'departure'
        ? 'Отметить уход'
        : 'Отметить перерыв';

  const addBreak = () => setBreaks((prev) => [...prev, { start: '13:00', end: '14:00', reason: '' }]);

  const removeBreak = (index: number) =>
    setBreaks((prev) => prev.filter((_, i) => i !== index));

  const updateBreak = (index: number, field: keyof BreakEntry, value: string) =>
    setBreaks((prev) => prev.map((b, i) => (i === index ? { ...b, [field]: value } : b)));

  const handleSubmit = async () => {
    if (!personId || !date) {
      setError('Выберите сотрудника и дату');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const computedHours =
        hours === ''
          ? computeHours(arrival, departure, plan)
          : Number(hours);
      const type = mode === 'break' ? 'break' : 'work';
      await timesheetApi.createBulkRecords([
        {
          personId,
          date,
          hours: computedHours,
          type,
          comment: buildComment(arrival, departure, breaks, note),
        },
      ]);
      onSaved();
      onClose();
      setPersonId('');
      setDepartmentId('');
      setArrival('');
      setDeparture('');
      setBreaks([]);
      setNote('');
      setHours('');
      setHoursManual(false);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Ошибка сохранения записи');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <DialogShell isOpen={isOpen} onClose={onClose} title={<><h3>{title}</h3></>} className="modal">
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
              <label htmlFor="timesheetrecordmodal-field-1">Сотрудник</label>
              <select id="timesheetrecordmodal-field-1"
                value={personId}
                onChange={(e) => {
                  setPersonId(e.target.value);
                  const p = people.find((x) => x.id === e.target.value);
                  if (p) setDepartmentId(p.departmentId || '');
                }}
              >
                <option value="">Выберите сотрудника</option>
                {<EmployeeOptions people={filteredPeople} />}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="timesheetrecordmodal-field-2">Подразделение</label>
              <select id="timesheetrecordmodal-field-2" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                <option value="">Все подразделения</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="timesheetrecordmodal-field-3">Дата</label>
              <input id="timesheetrecordmodal-field-3" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="form-group">
              <label htmlFor="timesheetrecordmodal-field-4">Приход</label>
              <input id="timesheetrecordmodal-field-4" type="time" value={arrival} onChange={(e) => setArrival(e.target.value)} />
            </div>
            <div className="form-group">
              <label htmlFor="timesheetrecordmodal-field-5">Уход</label>
              <input id="timesheetrecordmodal-field-5"
                type="time"
                value={departure}
                onChange={(e) => setDeparture(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label htmlFor="timesheetrecordmodal-field-6">Зачтённые часы (до {maxHours})</label>
              <input id="timesheetrecordmodal-field-6"
                type="number"
                step="0.5"
                min="0"
                max={maxHours}
                value={hours}
                onChange={(e) => {
                  setHoursManual(true);
                  const value = e.target.value;
                  setHours(value === '' ? '' : Math.max(0, Math.min(maxHours, Number(value))));
                }}
                placeholder="Авто"
              />
            </div>
            <div className="form-group full">
              <label>Перерывы</label>
              <div style={{ display: 'grid', gap: 8 }}>
                {breaks.map((b, idx) => (
                  <div key={idx} className="timesheet-break-row">
                    <input
                      type="time"
                      aria-label={`Начало перерыва ${idx + 1}`}
                      value={b.start}
                      onChange={(e) => updateBreak(idx, 'start', e.target.value)}
                    />
                    <span>—</span>
                    <input
                      type="time"
                      aria-label={`Конец перерыва ${idx + 1}`}
                      value={b.end}
                      onChange={(e) => updateBreak(idx, 'end', e.target.value)}
                    />
                    <input
                      type="text"
                      placeholder="Причина"
                      aria-label={`Причина перерыва ${idx + 1}`}
                      value={b.reason}
                      onChange={(e) => updateBreak(idx, 'reason', e.target.value)}
                      style={{ flex: 1 }}
                    />
                    <ActionButton icon={<ActionTrash2Icon size={18} />}
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => removeBreak(idx)}
                    >
                      Удалить
                    </ActionButton>
                  </div>
                ))}
                <ActionButton icon={<ActionPlusIcon size={18} />} type="button" className="btn btn-light btn-sm" onClick={addBreak}>
                  + Добавить перерыв
                </ActionButton>
              </div>
            </div>
            <div className="form-group full">
              <label htmlFor="timesheetrecordmodal-field-7">Примечание</label>
              <input id="timesheetrecordmodal-field-7"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Комментарий"
              />
            </div>
          </div>
        </div>
        <div className="modal-foot">
          <ActionButton icon={<ActionXIcon size={18} />} type="button" className="btn btn-light" onClick={onClose}>
            Отмена
          </ActionButton>
          <ActionButton icon={<ActionSaveIcon size={18} />} type="button" className="btn btn-primary" onClick={handleSubmit} disabled={loading}>
            {loading ? 'Сохранение...' : 'Сохранить'}
          </ActionButton>
        </div>
      </DialogShell>
  );
}
