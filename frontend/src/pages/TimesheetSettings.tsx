import { useEffect, useMemo, useState } from 'react';
import { timesheetApi } from '../api/timesheet';
import type { ScheduleDay } from '../types';

const DAYS = [
  { key: 'monday', label: 'Понедельник' },
  { key: 'tuesday', label: 'Вторник' },
  { key: 'wednesday', label: 'Среда' },
  { key: 'thursday', label: 'Четверг' },
  { key: 'friday', label: 'Пятница' },
  { key: 'saturday', label: 'Суббота' },
  { key: 'sunday', label: 'Воскресенье' },
];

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

export function TimesheetSettingsPage() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [settingsId, setSettingsId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [workDays, setWorkDays] = useState(5);
  const [weekStart, setWeekStart] = useState('Mon');
  const [dayStart, setDayStart] = useState('09:00');
  const [dayEnd, setDayEnd] = useState('18:00');
  const [schedule, setSchedule] = useState<Record<string, ScheduleDay>>(defaultSchedule());
  const [holidays, setHolidays] = useState<{ date: string; name: string }[]>([]);
  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [newHolidayName, setNewHolidayName] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    setSuccess('');
    timesheetApi
      .getSettings({ year, month })
      .then((list) => {
        const s = list[0];
        if (s) {
          setSettingsId(s.id);
          setWorkDays(s.workDays);
          setWeekStart(s.weekStart);
          const savedSchedule = (s.schedule as Record<string, ScheduleDay>) || defaultSchedule();
          const merged = { ...defaultSchedule(), ...savedSchedule };
          setSchedule(merged);
          setDayStart((s.schedule as Record<string, string>)?.dayStart as string || '09:00');
          setDayEnd((s.schedule as Record<string, string>)?.dayEnd as string || '18:00');
          setHolidays((s.holidays as { date: string; name: string }[]) || []);
        } else {
          setSettingsId(null);
          setWorkDays(5);
          setWeekStart('Mon');
          setDayStart('09:00');
          setDayEnd('18:00');
          setSchedule(defaultSchedule());
          setHolidays([]);
        }
      })
      .catch((err: any) => setError(err.response?.data?.message || 'Ошибка загрузки настроек'))
      .finally(() => setLoading(false));
  }, [year, month]);

  const totalHours = useMemo(() => {
    return Object.values(schedule).reduce((sum, d) => sum + (d.isWorking ? d.hours : 0), 0);
  }, [schedule]);

  const toggleWorking = (key: string) => {
    setSchedule((prev) => ({
      ...prev,
      [key]: { ...prev[key], isWorking: !prev[key].isWorking },
    }));
  };

  const updateHours = (key: string, value: number) => {
    setSchedule((prev) => ({
      ...prev,
      [key]: { ...prev[key], hours: value },
    }));
  };

  const addHoliday = () => {
    if (!newHolidayDate || !newHolidayName) return;
    setHolidays((prev) => [...prev, { date: newHolidayDate, name: newHolidayName }]);
    setNewHolidayDate('');
    setNewHolidayName('');
  };

  const removeHoliday = (index: number) => {
    setHolidays((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const payload = {
        year,
        month,
        workDays,
        weekStart,
        schedule: {
          ...schedule,
          dayStart,
          dayEnd,
        } as Record<string, unknown>,
        holidays,
      };
      if (settingsId) {
        await timesheetApi.updateSettings(settingsId, payload);
      } else {
        const created = await timesheetApi.createSettings(payload);
        setSettingsId(created.id);
      }
      setSuccess('Настройки сохранены');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Ошибка сохранения настроек');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <h2>Настройки табеля</h2>
          <p>График работы, выходные дни и праздники</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={handleSave} disabled={saving}>
          {saving ? 'Сохранение...' : 'Сохранить настройки'}
        </button>
      </div>

      <div className="card">
        <div className="card-body">
          {error && (
            <div
              className="notice"
              style={{
                marginBottom: '16px',
                background: 'var(--danger-soft)',
                color: 'var(--danger)',
              }}
            >
              {error}
            </div>
          )}
          {success && (
            <div
              className="notice"
              style={{
                marginBottom: '16px',
                background: 'var(--success-soft)',
                color: 'var(--success)',
              }}
            >
              {success}
            </div>
          )}
          {loading ? (
            <div className="empty">Загрузка...</div>
          ) : (
            <div className="form-grid">
              <div className="form-group">
                <label>Год</label>
                <input
                  type="number"
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                />
              </div>
              <div className="form-group">
                <label>Месяц</label>
                <select value={month} onChange={(e) => setMonth(Number(e.target.value))}>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>
                      {m.toString().padStart(2, '0')}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Рабочая неделя</label>
                <select value={workDays} onChange={(e) => setWorkDays(Number(e.target.value))}>
                  <option value={5}>5-дневная рабочая неделя</option>
                  <option value={6}>6-дневная рабочая неделя</option>
                </select>
              </div>
              <div className="form-group">
                <label>Начало недели</label>
                <select value={weekStart} onChange={(e) => setWeekStart(e.target.value)}>
                  <option value="Mon">Понедельник</option>
                  <option value="Sun">Воскресенье</option>
                </select>
              </div>
              <div className="form-group">
                <label>Начало рабочего дня</label>
                <input
                  type="time"
                  value={dayStart}
                  onChange={(e) => setDayStart(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Конец рабочего дня</label>
                <input type="time" value={dayEnd} onChange={(e) => setDayEnd(e.target.value)} />
              </div>
              <div className="form-group full">
                <label>График по дням недели</label>
                <div className="ts-schedule-grid">
                  <div className="ts-schedule-head">День</div>
                  <div className="ts-schedule-head">Рабочий</div>
                  <div className="ts-schedule-head">Часы</div>
                  {DAYS.map((day) => (
                    <div key={day.key} className="ts-schedule-row">
                      <div className="ts-schedule-day">{day.label}</div>
                      <div className="ts-schedule-check">
                        <input
                          type="checkbox"
                          id={`day-${day.key}`}
                          checked={schedule[day.key]?.isWorking ?? false}
                          onChange={() => toggleWorking(day.key)}
                        />
                        <label htmlFor={`day-${day.key}`}>Рабочий</label>
                      </div>
                      <div className="ts-schedule-hours">
                        <input
                          type="number"
                          value={schedule[day.key]?.hours ?? 0}
                          min={0}
                          max={24}
                          step={0.5}
                          disabled={!schedule[day.key]?.isWorking}
                          onChange={(e) => updateHours(day.key, Number(e.target.value))}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="ts-schedule-total">
                  Итого в неделю: <b>{totalHours}</b> ч
                </div>
              </div>
              <div className="form-group full">
                <label>Официальные праздники</label>
                {holidays.length === 0 ? (
                  <div className="empty">Нет праздников</div>
                ) : (
                  <div className="holiday-list">
                    {holidays.map((h, idx) => (
                      <div key={idx} className="holiday-item">
                        <span>
                          <b>{h.date}</b> — {h.name}
                        </span>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => removeHoliday(idx)}
                        >
                          Удалить
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ marginTop: 10, display: 'flex', gap: 8 }}>
                  <input
                    type="date"
                    value={newHolidayDate}
                    onChange={(e) => setNewHolidayDate(e.target.value)}
                  />
                  <input
                    type="text"
                    placeholder="Название праздника"
                    value={newHolidayName}
                    onChange={(e) => setNewHolidayName(e.target.value)}
                    style={{ flex: 1 }}
                  />
                  <button type="button" className="btn btn-light btn-sm" onClick={addHoliday}>
                    Добавить
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
