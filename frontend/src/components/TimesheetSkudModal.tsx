import { useEffect, useMemo, useState } from 'react';
import { hikcentralApi } from '../api/hikcentral';
import { peopleApi } from '../api/people';
import { timesheetApi } from '../api/timesheet';
import type { Person, TimesheetRecord } from '../types';

interface TimesheetSkudModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
  year: number;
  month: number;
}

function formatDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function TimesheetSkudModal({ isOpen, onClose, onSaved, year, month }: TimesheetSkudModalProps) {
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [mode, setMode] = useState<'merge' | 'overwrite'>('merge');

  const [startDate, setStartDate] = useState(formatDate(year, month, 1));
  const [endDate, setEndDate] = useState(formatDate(year, month, daysInMonth(year, month)));

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setInfo('');
    peopleApi.getAll().then(setPeople);
    setStartDate(formatDate(year, month, 1));
    setEndDate(formatDate(year, month, daysInMonth(year, month)));
  }, [isOpen, year, month]);

  const personBySkud = useMemo(() => {
    const byIin = new Map<string, Person>();
    const byCard = new Map<string, Person>();
    for (const p of people) {
      if (p.iin) byIin.set(p.iin, p);
      if (p.cardNumber) byCard.set(p.cardNumber, p);
    }
    return (skudPersonId: string, cardNo: string): Person | undefined =>
      byIin.get(skudPersonId) || byCard.get(cardNo);
  }, [people]);

  const handleTest = async () => {
    setLoading(true);
    setError('');
    setInfo('');
    try {
      const { count } = await hikcentralApi.getPersons();
      setInfo(`Связь с СКУД ок. Загружено ${count} сотрудников (mock).`);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Ошибка связи со СКУД');
    } finally {
      setLoading(false);
    }
  };

  const handleLoad = async () => {
    if (!startDate || !endDate) {
      setError('Укажите период');
      return;
    }
    setLoading(true);
    setError('');
    setInfo('');
    try {
      const [{ records }, existing] = await Promise.all([
        hikcentralApi.getTimesheet(startDate, endDate),
        timesheetApi.getRecords({ start: startDate, end: endDate }),
      ]);

      const existingByPersonDate = new Map<string, TimesheetRecord>();
      for (const r of existing) {
        existingByPersonDate.set(`${r.personId}|${r.date.slice(0, 10)}`, r);
      }

      const toCreate: { personId: string; date: string; hours?: number; type: string; comment: string }[] = [];
      const skipped: string[] = [];

      for (const rec of records) {
        const person = personBySkud(rec.personId, rec.cardNo);
        if (!person) {
          skipped.push(rec.personName || rec.personId);
          continue;
        }
        const date = rec.date.slice(0, 10);
        const arrival = rec.arrival?.slice(0, 5) || '';
        const departure = rec.departure?.slice(0, 5) || '';
        const breaks = rec.breaks?.map((b) => ({
          start: b.start?.slice(0, 5) || '',
          end: b.end?.slice(0, 5) || '',
          reason: b.reason || 'Перерыв',
        })) || [];
        const comment = JSON.stringify({ arrival, departure, breaks, note: 'Загружено из СКУД' });
        const hours = computeHours(arrival, departure, breaks);
        const existingRecord = existingByPersonDate.get(`${person.id}|${date}`);

        if (existingRecord) {
          if (mode === 'overwrite') {
            await timesheetApi.updateRecord(existingRecord.id, {
              hours,
              type: 'work',
              comment,
            });
          } else {
            await timesheetApi.updateRecord(existingRecord.id, {
              comment,
            });
          }
        } else {
          const finalHours = hours ?? 0;
          toCreate.push({
            personId: person.id,
            date,
            hours: finalHours,
            type: 'work',
            comment,
          });
        }
      }

      if (toCreate.length > 0) {
        await timesheetApi.createBulkRecords(toCreate);
      }

      const skippedMsg = skipped.length > 0 ? ` Не найдены: ${[...new Set(skipped)].join(', ')}.` : '';
      setInfo(
        `Загружено ${records.length} записей. Создано ${toCreate.length}, обновлено ${
          records.length - toCreate.length - skipped.length
        }.${skippedMsg}`,
      );
      onSaved();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Ошибка загрузки из СКУД');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop show" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
        <div className="modal-head">
          <h3>Загрузить из СКУД HikCentral</h3>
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
          {info && (
            <div
              className="notice"
              style={{
                marginBottom: '14px',
                background: 'var(--success-soft)',
                color: 'var(--success)',
              }}
            >
              {info}
            </div>
          )}
          <div className="form-grid">
            <div className="form-group">
              <label>С начала периода</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>По конец периода</label>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
            <div className="form-group full">
              <label>Режим загрузки</label>
              <div style={{ display: 'flex', gap: 16 }}>
                <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input
                    type="radio"
                    name="skud-mode"
                    value="merge"
                    checked={mode === 'merge'}
                    onChange={() => setMode('merge')}
                  />
                  Объединить
                </label>
                <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input
                    type="radio"
                    name="skud-mode"
                    value="overwrite"
                    checked={mode === 'overwrite'}
                    onChange={() => setMode('overwrite')}
                  />
                  Перезаписать часы
                </label>
              </div>
            </div>
          </div>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn btn-light" onClick={onClose}>
            Закрыть
          </button>
          <button
            type="button"
            className="btn btn-light"
            onClick={handleTest}
            disabled={loading}
          >
            Тест связи
          </button>
          <button
            type="button"
            className="btn btn-success"
            onClick={handleLoad}
            disabled={loading}
          >
            {loading ? 'Загрузка...' : 'Загрузить'}
          </button>
        </div>
      </div>
    </div>
  );
}

function computeHours(
  arrival: string,
  departure: string,
  breaks: { start: string; end: string }[],
): number | undefined {
  const parse = (v: string) => {
    if (!v) return null;
    const [h, m] = v.split(':').map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) return null;
    return h * 60 + m;
  };
  const a = parse(arrival);
  const d = parse(departure);
  if (a == null || d == null) return undefined;
  let total = d - a;
  for (const b of breaks) {
    const s = parse(b.start);
    const e = parse(b.end);
    if (s != null && e != null && e > s) total -= e - s;
  }
  return Math.max(0, total / 60);
}
