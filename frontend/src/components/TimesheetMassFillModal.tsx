import { useEffect, useMemo, useState } from 'react';
import { branchesApi } from '../api/branches';
import { peopleApi } from '../api/people';
import { timesheetApi } from '../api/timesheet';
import type { Branch, Person, ScheduleDay, TimesheetSettings } from '../types';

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
    monday: { isWorking: true, hours: 8 },
    tuesday: { isWorking: true, hours: 8 },
    wednesday: { isWorking: true, hours: 8 },
    thursday: { isWorking: true, hours: 8 },
    friday: { isWorking: true, hours: 8 },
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
  const [branches, setBranches] = useState<Branch[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [settings, setSettings] = useState<TimesheetSettings | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [selectedYear, setSelectedYear] = useState(year);
  const [selectedMonth, setSelectedMonth] = useState(month);
  const [branchId, setBranchId] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [hours, setHours] = useState(8);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setSelectedYear(year);
    setSelectedMonth(month);
    branchesApi.getAll().then(setBranches);
    peopleApi.getAll().then(setPeople);
    timesheetApi
      .getSettings({ year, month })
      .then((list) => setSettings(list[0] ?? null))
      .catch(() => setSettings(null));
  }, [isOpen, year, month]);

  const filteredPeople = useMemo(() => {
    if (!branchId) return people;
    return people.filter((p) => p.branchId === branchId);
  }, [people, branchId]);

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
    const ids = filteredPeople.map((p) => p.id);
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
      setBranchId('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Ошибка массового заполнения');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop show" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
        <div className="modal-head">
          <h3>Заполнить месяц</h3>
          <button type="button" className="close" onClick={onClose}>
            ✕
          </button>
        </div>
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
              <label>Год</label>
              <input
                type="number"
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
              />
            </div>
            <div className="form-group">
              <label>Месяц</label>
              <select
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
              <label>Филиал (фильтр)</label>
              <select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                <option value="">Все филиалы</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Часов по умолчанию</label>
              <input
                type="number"
                min={0}
                max={24}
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
                {filteredPeople.map((p) => (
                  <label key={p.id} style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(p.id)}
                      onChange={() => togglePerson(p.id)}
                    />
                    {p.name}
                  </label>
                ))}
                {filteredPeople.length === 0 && (
                  <div style={{ color: 'var(--muted)' }}>Нет сотрудников</div>
                )}
              </div>
            </div>
          </div>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn btn-light" onClick={onClose}>
            Отмена
          </button>
          <button type="button" className="btn btn-primary" onClick={handleSubmit} disabled={loading}>
            {loading ? 'Сохранение...' : 'Заполнить'}
          </button>
        </div>
      </div>
    </div>
  );
}
