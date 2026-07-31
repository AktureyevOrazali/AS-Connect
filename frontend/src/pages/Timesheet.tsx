import { useEffect, useMemo, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { branchesApi } from '../api/branches';
import { peopleApi } from '../api/people';
import { timesheetApi } from '../api/timesheet';
import { TimesheetRecordModal } from '../components/TimesheetRecordModal';
import { TimesheetMassFillModal } from '../components/TimesheetMassFillModal';
import { TimesheetSkudModal } from '../components/TimesheetSkudModal';
import { formatDate } from '../utils/format';
import type { Branch, Person, TimesheetRecord } from '../types';

const MONTHS = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

interface ParsedRecord {
  id: string;
  personId: string;
  date: string;
  hours?: number;
  type?: string;
  arrival: string;
  departure: string;
  breaks: { start: string; end: string; reason?: string }[];
  note: string;
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function formatDateInput(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseRecord(record: TimesheetRecord): ParsedRecord {
  let details: Record<string, unknown> = {};
  if (record.comment) {
    try {
      details = JSON.parse(record.comment) as Record<string, unknown>;
    } catch {
      details = { note: record.comment };
    }
  }
  return {
    id: record.id,
    personId: record.personId,
    date: record.date.slice(0, 10),
    hours: record.hours,
    type: record.type,
    arrival: (details.arrival as string) || '',
    departure: (details.departure as string) || '',
    breaks: (details.breaks as { start: string; end: string; reason?: string }[]) || [],
    note: (details.note as string) || '',
  };
}

function workingDaysInMonth(year: number, month: number): number {
  const total = daysInMonth(year, month);
  let count = 0;
  for (let d = 1; d <= total; d++) {
    const dayOfWeek = new Date(year, month - 1, d).getDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) count++;
  }
  return count;
}

export function TimesheetPage() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [branchId, setBranchId] = useState('');
  const [personId, setPersonId] = useState('');
  const [search, setSearch] = useState('');

  const [branches, setBranches] = useState<Branch[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [records, setRecords] = useState<TimesheetRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [arrivalOpen, setArrivalOpen] = useState(false);
  const [departureOpen, setDepartureOpen] = useState(false);
  const [breakOpen, setBreakOpen] = useState(false);
  const [massFillOpen, setMassFillOpen] = useState(false);
  const [skudOpen, setSkudOpen] = useState(false);

  const start = formatDateInput(year, month, 1);
  const end = formatDateInput(year, month, daysInMonth(year, month));

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [branchesData, peopleData, recordsData] = await Promise.all([
        branchesApi.getAll(),
        peopleApi.getAll(),
        timesheetApi.getRecords({ personId: personId || undefined, start, end }),
      ]);
      setBranches(branchesData);
      setPeople(peopleData);
      setRecords(recordsData);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Ошибка загрузки табеля');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [year, month, branchId, personId]);

  const filteredPeople = useMemo(() => {
    if (!branchId) return people;
    return people.filter((p) => p.branchId === branchId);
  }, [people, branchId]);

  const parsedRows = useMemo(() => {
    const personMap = new Map(people.map((p) => [p.id, p]));
    return records.map((r) => ({
      ...parseRecord(r),
      person: personMap.get(r.personId),
    }));
  }, [records, people]);

  const filteredRows = useMemo(() => {
    const term = search.toLowerCase();
    return parsedRows.filter((row) => {
      if (branchId && row.person?.branchId !== branchId) return false;
      if (personId && row.personId !== personId) return false;
      if (!term) return true;
      const text = `${row.person?.name || ''} ${row.person?.position || ''}`.toLowerCase();
      return text.includes(term);
    });
  }, [parsedRows, branchId, personId, search]);

  const stats = useMemo(() => {
    const uniquePeople = new Set(filteredRows.map((r) => r.personId));
    const totalHours = filteredRows.reduce((sum, r) => sum + (r.hours || 0), 0);
    const avg = uniquePeople.size ? totalHours / Math.max(1, uniquePeople.size) / workingDaysInMonth(year, month) : 0;
    return {
      people: uniquePeople.size,
      workDays: workingDaysInMonth(year, month),
      avgHours: Number(avg.toFixed(1)),
      records: filteredRows.length,
    };
  }, [filteredRows, year, month]);

  const handleCsv = () => alert('CSV export stub');

  return (
    <div>
      <div className="page-head">
        <div>
          <h2>Табель рабочего времени</h2>
          <p>Учет прихода, ухода, перерывов и отработанных часов по сотрудникам</p>
        </div>
        <div className="actions">
          <button type="button" className="btn btn-light" onClick={handleCsv}>
            CSV
          </button>
          <button type="button" className="btn btn-light" onClick={() => setMassFillOpen(true)}>
            Заполнить месяц
          </button>
          <button type="button" className="btn btn-success" onClick={() => setSkudOpen(true)}>
            Загрузить из СКУД
          </button>
          <NavLink to="/timesheet-settings" className="btn btn-primary">
            Настройки
          </NavLink>
        </div>
      </div>

      <div className="grid stats">
        <div className="card stat">
          <div className="stat-top">
            <div className="stat-icon">👤</div>
            <span className="status status-blue">Сотрудников</span>
          </div>
          <div className="stat-value">{stats.people}</div>
          <div className="stat-label">В выборке</div>
        </div>
        <div className="card stat">
          <div className="stat-top">
            <div className="stat-icon">📅</div>
            <span className="status status-green">Рабочих дней</span>
          </div>
          <div className="stat-value">{stats.workDays}</div>
          <div className="stat-label">В текущем месяце</div>
        </div>
        <div className="card stat">
          <div className="stat-top">
            <div className="stat-icon">⏰</div>
            <span className="status status-yellow">Среднее время</span>
          </div>
          <div className="stat-value">{stats.avgHours}</div>
          <div className="stat-label">Часов за день</div>
        </div>
        <div className="card stat">
          <div className="stat-top">
            <div className="stat-icon">📝</div>
            <span className="status status-blue">Записей</span>
          </div>
          <div className="stat-value">{stats.records}</div>
          <div className="stat-label">Отметок</div>
        </div>
      </div>

      <div className="card" style={{ marginTop: '17px' }}>
        <div className="toolbar">
          <select value={month} onChange={(e) => setMonth(Number(e.target.value))}>
            {MONTHS.map((m, idx) => (
              <option key={m} value={idx + 1}>
                {m}
              </option>
            ))}
          </select>
          <select value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
            <option value="">Все филиалы</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <select value={personId} onChange={(e) => setPersonId(e.target.value)}>
            <option value="">Все сотрудники</option>
            {filteredPeople.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <input
            placeholder="Поиск по ФИО или должности"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="btn btn-success btn-sm"
              onClick={() => setArrivalOpen(true)}
            >
              Отметить приход
            </button>
            <button
              type="button"
              className="btn btn-light btn-sm"
              onClick={() => setDepartureOpen(true)}
            >
              Отметить уход
            </button>
            <button
              type="button"
              className="btn btn-light btn-sm"
              onClick={() => setBreakOpen(true)}
            >
              Добавить перерыв
            </button>
          </div>
        </div>

        {error && (
          <div
            className="notice"
            style={{
              margin: '16px 18px',
              background: 'var(--danger-soft)',
              color: 'var(--danger)',
            }}
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="empty">Загрузка...</div>
        ) : filteredRows.length === 0 ? (
          <div className="empty">Табель пуст</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Сотрудник</th>
                  <th>Дата</th>
                  <th>Приход</th>
                  <th>Уход</th>
                  <th>Перерывы</th>
                  <th>Часы</th>
                  <th>Примечание</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row) => (
                  <tr key={row.id}>
                    <td>{row.person?.name || row.personId}</td>
                    <td>{formatDate(row.date)}</td>
                    <td>{row.arrival || '—'}</td>
                    <td>{row.departure || '—'}</td>
                    <td>
                      {row.breaks.length > 0
                        ? row.breaks.map((b) => `${b.start}-${b.end}`).join(', ')
                        : '—'}
                    </td>
                    <td>{row.hours ?? '—'}</td>
                    <td>{row.note || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <TimesheetRecordModal
        isOpen={arrivalOpen}
        onClose={() => setArrivalOpen(false)}
        onSaved={load}
        mode="arrival"
      />
      <TimesheetRecordModal
        isOpen={departureOpen}
        onClose={() => setDepartureOpen(false)}
        onSaved={load}
        mode="departure"
      />
      <TimesheetRecordModal
        isOpen={breakOpen}
        onClose={() => setBreakOpen(false)}
        onSaved={load}
        mode="break"
      />
      <TimesheetMassFillModal
        isOpen={massFillOpen}
        onClose={() => setMassFillOpen(false)}
        onSaved={load}
        year={year}
        month={month}
      />
      <TimesheetSkudModal
        isOpen={skudOpen}
        onClose={() => setSkudOpen(false)}
        onSaved={load}
        year={year}
        month={month}
      />
    </div>
  );
}
