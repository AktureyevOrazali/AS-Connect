import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { ToggleSquash } from '../components/ToggleSquash';
import { CalendarDays as ActionCalendarDaysIcon, FilterX as ActionFilterXIcon, Plus as ActionPlusIcon, Save as ActionSaveIcon, Trash2 as ActionTrash2Icon } from '../icons';
import { ActionButton } from '../components/ActionButton';
import { useFeedback } from '../components/feedback';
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
    monday: { isWorking: true, hours: 7 },
    tuesday: { isWorking: true, hours: 7 },
    wednesday: { isWorking: true, hours: 7 },
    thursday: { isWorking: true, hours: 7 },
    friday: { isWorking: true, hours: 7 },
    saturday: { isWorking: false, hours: 0 },
    sunday: { isWorking: false, hours: 0 },
  };
}

export function TimesheetSettingsPage() {
  const { confirm } = useFeedback();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [settingsId, setSettingsId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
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
          const savedSchedule = (s.schedule as Record<string, ScheduleDay>) || defaultSchedule();
          const merged = { ...defaultSchedule(), ...savedSchedule };
          setSchedule(merged);
          setWorkDays(merged.saturday?.isWorking ? 6 : s.workDays || 5);
          setWeekStart(s.weekStart);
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
      [key]: { ...prev[key], isWorking: !prev[key].isWorking, hours: !prev[key].isWorking ? 7 : 0 },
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

  const fillHolidays = async () => {
    try {
      const list = await timesheetApi.getHolidays(year);
      const monthStr = String(month).padStart(2, '0');
      setHolidays(list.filter((h) => h.date.slice(5, 7) === monthStr));
      setSuccess('Праздники заполнены автоматически. Проверь и скорректируй список.');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Ошибка загрузки праздников');
    }
  };

  const clearHolidays = async () => {
    if (await confirm('Очистить список праздников?')) {
      setHolidays([]);
    }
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
      <div className="page-head page-controls">
        
        <ActionButton icon={<ActionSaveIcon size={18} />} type="button" className="btn btn-primary" onClick={handleSave} disabled={saving}>
          {saving ? 'Сохранение...' : 'Сохранить настройки'}
        </ActionButton>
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
            <LoadingSkeleton variant="form" rows={4} />
          ) : (
            <div className="form-grid">
              <h3 className="page-form-heading">Период и рабочая неделя</h3>
              <div className="form-group">
                <label htmlFor="timesheetsettings-field-1">Год</label>
                <input id="timesheetsettings-field-1"
                  type="number"
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                />
              </div>
              <div className="form-group">
                <label htmlFor="timesheetsettings-field-2">Месяц</label>
                <select id="timesheetsettings-field-2" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>
                      {m.toString().padStart(2, '0')}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="timesheetsettings-field-3">Рабочая неделя</label>
                <select id="timesheetsettings-field-3" value={workDays} onChange={(e) => { const count = Number(e.target.value); setWorkDays(count); setSchedule(prev => ({...prev, saturday: {...prev.saturday, isWorking: count === 6, hours: count === 6 ? 7 : 0}})); }}>
                  <option value={5}>5-дневная рабочая неделя</option>
                  <option value={6}>6-дневная рабочая неделя</option>
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="timesheetsettings-field-4">Начало недели</label>
                <select id="timesheetsettings-field-4" value={weekStart} onChange={(e) => setWeekStart(e.target.value)}>
                  <option value="Mon">Понедельник</option>
                  <option value="Sun">Воскресенье</option>
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="timesheetsettings-field-5">Начало рабочего дня</label>
                <input id="timesheetsettings-field-5"
                  type="time"
                  value={dayStart}
                  onChange={(e) => setDayStart(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label htmlFor="timesheetsettings-field-6">Конец рабочего дня</label>
                <input id="timesheetsettings-field-6" type="time" value={dayEnd} onChange={(e) => setDayEnd(e.target.value)} />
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
                        <ToggleSquash
                          id={`day-${day.key}`}
                          aria-label={`Рабочий день: ${day.label}`}
                          checked={schedule[day.key]?.isWorking ?? false}
                          onChange={() => toggleWorking(day.key)}
                        />
                        <label htmlFor={`day-${day.key}`}>Рабочий</label>
                      </div>
                      <div className="ts-schedule-hours">
                        <input
                          type="number"
                          aria-label={`Рабочие часы: ${day.label}`}
                          value={schedule[day.key]?.hours ?? 0}
                          min={0}
                          max={7}
                          step={0.5}
                          disabled={!schedule[day.key]?.isWorking}
                          readOnly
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
                <div className="holiday-label-row">
                  <label>Официальные праздники</label>
                  <div className="holiday-actions">
                    <ActionButton icon={<ActionCalendarDaysIcon size={18} />}
                      type="button"
                      className="btn btn-light btn-sm"
                      onClick={fillHolidays}
                      disabled={loading}
                    >
                      Заполнить автоматически
                    </ActionButton>
                    {holidays.length > 0 && (
                      <ActionButton icon={<ActionFilterXIcon size={18} />}
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={clearHolidays}
                      >
                        Очистить
                      </ActionButton>
                    )}
                  </div>
                </div>
                {holidays.length === 0 ? (
                  <div className="empty">Нет праздников</div>
                ) : (
                  <div className="holiday-list">
                    {holidays.map((h, idx) => (
                      <div key={idx} className="holiday-item">
                        <span>
                          <b>{h.date}</b> — {h.name}
                        </span>
                        <ActionButton icon={<ActionTrash2Icon size={18} />}
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => removeHoliday(idx)}
                        >
                          Удалить
                        </ActionButton>
                      </div>
                    ))}
                  </div>
                )}
                <div className="holiday-create">
                  <input
                    type="date"
                    aria-label="Дата праздника"
                    value={newHolidayDate}
                    onChange={(e) => setNewHolidayDate(e.target.value)}
                  />
                  <input
                    type="text"
                    aria-label="Название праздника" placeholder="Название праздника"
                    value={newHolidayName}
                    onChange={(e) => setNewHolidayName(e.target.value)}
                    style={{ flex: 1 }}
                  />
                  <ActionButton icon={<ActionPlusIcon size={18} />} type="button" className="btn btn-light btn-sm" onClick={addHoliday}>
                    Добавить
                  </ActionButton>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
