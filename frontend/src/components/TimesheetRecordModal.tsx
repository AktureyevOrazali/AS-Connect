import { useEffect, useMemo, useState } from 'react';
import { branchesApi } from '../api/branches';
import { peopleApi } from '../api/people';
import { timesheetApi } from '../api/timesheet';
import type { Branch, Person } from '../types';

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

export function TimesheetRecordModal({
  isOpen,
  onClose,
  onSaved,
  mode = 'arrival',
}: TimesheetRecordModalProps) {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [branchId, setBranchId] = useState('');
  const [personId, setPersonId] = useState('');
  const [date, setDate] = useState(todayStr());
  const [arrival, setArrival] = useState(mode === 'arrival' ? '09:00' : '');
  const [departure, setDeparture] = useState(mode === 'departure' ? '18:00' : '');
  const [breaks, setBreaks] = useState<BreakEntry[]>(
    mode === 'break' ? [{ start: '13:00', end: '14:00', reason: 'Обед' }] : [],
  );
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    branchesApi.getAll().then(setBranches);
    peopleApi.getAll().then(setPeople);
  }, [isOpen]);

  const filteredPeople = useMemo(() => {
    if (!branchId) return people;
    return people.filter((p) => p.branchId === branchId);
  }, [people, branchId]);

  useEffect(() => {
    if (branchId && filteredPeople.length > 0 && !filteredPeople.find((p) => p.id === personId)) {
      setPersonId(filteredPeople[0].id);
    }
  }, [branchId, filteredPeople, personId]);

  const title =
    mode === 'arrival'
      ? 'Отметить приход'
      : mode === 'departure'
        ? 'Отметить уход'
        : 'Добавить запись';

  const addBreak = () => setBreaks((prev) => [...prev, { start: '13:00', end: '14:00', reason: '' }]);

  const removeBreak = (index: number) =>
    setBreaks((prev) => prev.filter((_, i) => i !== index));

  const updateBreak = (index: number, field: keyof BreakEntry, value: string) =>
    setBreaks((prev) => prev.map((b, i) => (i === index ? { ...b, [field]: value } : b)));

  const computeHours = (): number | undefined => {
    const arrivalMin = parseTime(arrival);
    const departureMin = parseTime(departure);
    if (arrivalMin == null || departureMin == null) return undefined;
    let total = departureMin - arrivalMin;
    for (const b of breaks) {
      const s = parseTime(b.start);
      const e = parseTime(b.end);
      if (s != null && e != null && e > s) {
        total -= e - s;
      }
    }
    return Math.max(0, total / 60);
  };

  const handleSubmit = async () => {
    if (!personId || !date) {
      setError('Выберите сотрудника и дату');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const hours = computeHours();
      const type = mode === 'break' ? 'break' : 'work';
      await timesheetApi.createBulkRecords([
        {
          personId,
          date,
          hours,
          type,
          comment: buildComment(arrival, departure, breaks, note),
        },
      ]);
      onSaved();
      onClose();
      setPersonId('');
      setBranchId('');
      setArrival('');
      setDeparture('');
      setBreaks([]);
      setNote('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Ошибка сохранения записи');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop show" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{title}</h3>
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
              <label>Сотрудник</label>
              <select
                value={personId}
                onChange={(e) => {
                  setPersonId(e.target.value);
                  const p = people.find((x) => x.id === e.target.value);
                  if (p) setBranchId(p.branchId);
                }}
              >
                <option value="">Выберите сотрудника</option>
                {filteredPeople.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Филиал</label>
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
              <label>Дата</label>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Приход</label>
              <input type="time" value={arrival} onChange={(e) => setArrival(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Уход</label>
              <input
                type="time"
                value={departure}
                onChange={(e) => setDeparture(e.target.value)}
              />
            </div>
            <div className="form-group full">
              <label>Перерывы</label>
              <div style={{ display: 'grid', gap: 8 }}>
                {breaks.map((b, idx) => (
                  <div key={idx} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <input
                      type="time"
                      value={b.start}
                      onChange={(e) => updateBreak(idx, 'start', e.target.value)}
                    />
                    <span>—</span>
                    <input
                      type="time"
                      value={b.end}
                      onChange={(e) => updateBreak(idx, 'end', e.target.value)}
                    />
                    <input
                      type="text"
                      placeholder="Причина"
                      value={b.reason}
                      onChange={(e) => updateBreak(idx, 'reason', e.target.value)}
                      style={{ flex: 1 }}
                    />
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => removeBreak(idx)}
                    >
                      Удалить
                    </button>
                  </div>
                ))}
                <button type="button" className="btn btn-light btn-sm" onClick={addBreak}>
                  + Добавить перерыв
                </button>
              </div>
            </div>
            <div className="form-group full">
              <label>Примечание</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Комментарий"
              />
            </div>
          </div>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn btn-light" onClick={onClose}>
            Отмена
          </button>
          <button type="button" className="btn btn-primary" onClick={handleSubmit} disabled={loading}>
            {loading ? 'Сохранение...' : 'Сохранить'}
          </button>
        </div>
      </div>
    </div>
  );
}
