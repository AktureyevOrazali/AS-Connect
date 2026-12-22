import { lazy, Suspense, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarWeek } from '../components/CalendarWeek';
import { CalendarEventDetails, calendarTimeLabel } from '../components/CalendarEventDetails';
import { CalendarMonthNavigation } from '../components/CalendarMonthNavigation';
import { CalendarPagination } from '../components/CalendarPagination';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { PillGlide } from '../components/PillGlide';
import { planningApi, type CalendarEvent } from '../api/planning';
import { useAuthStore } from '../store/auth';
import { portalDate } from '../utils/analytics';
import { calendarMonthDays } from '../utils/calendarMonth';
import { dateAt, earliestDay, latestDay, mondayOf, shiftDay } from '../utils/calendarWeek';
import { contentLayout } from '../utils/contentLayout';
import { formatDate } from '../utils/format';
import { calendarPath, canAccessPath, tripsCalendarPath, vacationsCalendarPath } from '../router/sections';
import '../styles/calendar-month.css';
import './MyCalendar.css';

const TripsCalendar = lazy(() => import('./Trips').then(module => ({ default: module.TripsPage })));
const VacationsCalendar = lazy(() => import('./Vacations').then(module => ({ default: module.VacationsPage })));

export interface CalendarPeriod {
  month: string;
  onMonthChange: (month: string) => void;
}

function isCalendarMonth(value: string, max = '2100-12') {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && value >= '1900-01' && value <= max;
}

export function MyCalendarPage() {
  const permissions = useAuthStore(state => state.user?.permissions);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const requestedWeek = params.get('week') ?? '';
  const weekDate = dateAt(requestedWeek);
  const initialWeek = requestedWeek >= earliestDay && requestedWeek <= latestDay && weekDate.getUTCDay() === 1
    && weekDate.toISOString().slice(0, 10) === requestedWeek
    ? requestedWeek : undefined;
  const initialMonth = params.get('month') ?? initialWeek?.slice(0, 7) ?? '';
  const today = portalDate();
  const [selectedMonth, setMonth] = useState(isCalendarMonth(initialMonth, '2199-12') ? initialMonth : today.slice(0, 7));
  const tripsAllowed = canAccessPath('/trip-calendar', permissions);
  const vacationsAllowed = canAccessPath('/vacations', permissions);
  const selected = params.get('calendar');
  const view = selected === 'trips' && tripsAllowed ? 'trips'
    : selected === 'vacations' && vacationsAllowed ? 'vacations' : 'personal';
  const maxMonth = view === 'vacations' ? '2199-12' : '2100-12';
  const month = isCalendarMonth(selectedMonth, maxMonth) ? selectedMonth : today.slice(0, 7);
  const changeMonth = (value: string) => { if (isCalendarMonth(value, maxMonth)) setMonth(value); };
  const calendars = { personal: calendarPath, trips: tripsCalendarPath, vacations: vacationsCalendarPath };
  const calendarPicker = (tripsAllowed || vacationsAllowed) && (
    <select className="calendar-picker" aria-label="Календарь" value={view} onChange={event => {
      navigate(calendars[event.target.value as keyof typeof calendars]);
    }}>
      <option value="personal">Мой план</option>
      {tripsAllowed && <option value="trips">Командировки</option>}
      {vacationsAllowed && <option value="vacations">Отпуска</option>}
    </select>
  );
  return <div className="calendar-workspace">
    <Suspense fallback={<LoadingSkeleton variant="calendar" rows={4} label="Загрузка календаря" />}>
      {view === 'trips' ? <TripsCalendar month={month} onMonthChange={changeMonth} calendarPicker={calendarPicker} />
        : view === 'vacations' ? <VacationsCalendar month={month} onMonthChange={changeMonth} calendarPicker={calendarPicker} />
          : <PersonalCalendar month={month} onMonthChange={changeMonth} calendarPicker={calendarPicker} initialWeek={initialWeek} />}
    </Suspense>
  </div>;
}

const calendarViews = { week: 'Неделя', agenda: 'Повестка', month: 'Месяц' } as const;
type CalendarView = keyof typeof calendarViews;
const mobileDay = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', weekday: 'short', timeZone: 'UTC' });
const rangeDay = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

function PersonalCalendar({ month, onMonthChange, calendarPicker, initialWeek }: CalendarPeriod & { calendarPicker: ReactNode; initialWeek?: string }) {
  const user = useAuthStore(s => s.user);
  const [params, setParams] = useSearchParams();
  const today = portalDate();
  const [week, setWeek] = useState(() => initialWeek ?? mondayOf(today.startsWith(month) ? today : `${month}-01`));
  const [busy, setBusy] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent>();
  const requestedView = params.get('view');
  const view = requestedView === 'month' || requestedView === 'agenda' ? requestedView : 'week';
  const monthActive = view === 'month';
  const schedule = useQuery({
    queryKey: ['my-calendar', user?.id, month],
    queryFn: () => planningApi.myCalendar(month),
    enabled: !!user?.personId && monthActive,
    refetchInterval: 15000,
  });
  const events = useQuery({
    queryKey: ['calendar-events', user?.id, month],
    queryFn: () => planningApi.calendarEvents({ month }),
    enabled: !!user && monthActive,
    refetchInterval: 15000,
  });
  const monthDays = monthActive ? calendarMonthDays(month) : [];
  const nextWeek = shiftDay(week, 7);
  const todayWeek = mondayOf(today);

  function selectWeek(start: string) {
    setWeek(start);
    onMonthChange(start.slice(0, 7));
  }

  function setView(next: CalendarView) {
    setParams(previous => {
      const query = new URLSearchParams(previous);
      if (next === 'week') query.delete('view');
      else query.set('view', next);
      return query;
    });
  }

  return <div className="page my-calendar" {...contentLayout(monthActive ? monthDays.length : 7, 'calendar')}>
    <header className="calendar-toolbar personal-calendar-toolbar">
      {monthActive ? <CalendarMonthNavigation month={month} label="Месяц календаря" onMonthChange={value => {
        if (isCalendarMonth(value)) {
          onMonthChange(value);
          setWeek(mondayOf(today.startsWith(value) ? today : `${value}-01`));
        }
      }} /> : <div className="calendar-toolbar-period">
        <h2 aria-live="polite">{rangeDay.formatRange(dateAt(week), dateAt(shiftDay(week, 6)))}</h2>
        <CalendarPagination period="week" disabled={busy} current={week === todayWeek}
          previous={week > earliestDay ? () => selectWeek(shiftDay(week, -7)) : undefined}
          next={nextWeek <= latestDay ? () => selectWeek(nextWeek) : undefined} today={() => selectWeek(todayWeek)} />
      </div>}
      <div className="calendar-toolbar-actions">
        {calendarPicker}
        <PillGlide className="segmented-glide calendar-view" role="group" aria-label="Вид календаря">
          {(Object.keys(calendarViews) as CalendarView[]).map(value => (
            <button key={value} type="button" data-tour={value === 'month' ? 'calendar-month' : undefined}
              aria-pressed={view === value} onClick={() => setView(value)}>{calendarViews[value]}</button>
          ))}
        </PillGlide>
      </div>
    </header>
    {!monthActive && user && <CalendarWeek week={week} today={today} userId={user.id} agenda={view === 'agenda'} onWeekChange={selectWeek} busy={busy} setBusy={setBusy} />}
    {monthActive && (events.isPending || (user?.personId && schedule.isPending) ?
      <LoadingSkeleton variant="calendar" rows={4} label="Загрузка календаря" /> :
      <>
        {events.isError && <div className="alert alert-error" role="alert">Не удалось загрузить события. <button className="btn btn-light" onClick={() => void events.refetch()}>Повторить</button></div>}
        {schedule.isError && <div className="alert alert-error" role="alert">Не удалось загрузить рабочий график. <button className="btn btn-light" onClick={() => void schedule.refetch()}>Повторить</button></div>}
        <div className="month-calendar-scroll personal-month" role="region" aria-label="Мой план на месяц">
          <div className="month-calendar-grid">
          {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(day => <div className="month-calendar-weekday" key={day}>{day}</div>)}
          {monthDays.map((date, index) => {
            const outside = !date.startsWith(month);
            if (outside) return <div key={date} className={`month-calendar-day is-outside${index % 7 > 4 ? ' is-weekend' : ''}`}>
              <time className="month-calendar-date" dateTime={date}>{Number(date.slice(8))}</time>
            </div>;
            const plan = schedule.data?.plans.find(p => p.date.slice(0, 10) === date);
            const working = plan?.isWorking ?? schedule.data?.calendar.find(d => d.date === date)?.isWorking;
            const absences = [...new Set(schedule.data?.absences.filter(a => a.date === date).map(a => a.kind))];
            const hours = working === true && plan ? `${plan.workStart}–${plan.workEnd}` : undefined;
            const dayStatus = absences.join(' · ') || hours || (working === true ? 'Рабочий день' : working === false ? 'Выходной' : '');
            const weekend = working === false || (working === undefined && index % 7 > 4);
            const dayEvents = events.data?.filter(event => event.day === date).sort((a, b) => a.startMinute - b.startMinute);
            return <section key={date} className={`month-calendar-day${weekend ? ' is-weekend' : ''}${date === today ? ' is-today' : ''}`} aria-label={formatDate(date)}>
              <div className="personal-month-day-head">
                <button type="button" className="month-calendar-date my-calendar-day-open" aria-label={`Открыть неделю, ${formatDate(date)}`} onClick={() => {
                  selectWeek(mondayOf(date));
                  setView('week');
                }}><time dateTime={date} aria-current={date === today ? 'date' : undefined}>
                  <span className="personal-month-date-number">{Number(date.slice(8))}</span>
                  <span className="personal-month-date-mobile">{mobileDay.format(new Date(`${date}T00:00:00Z`))}</span>
                </time></button>
                {dayStatus && <span className={`personal-month-day-status${absences.length ? ' is-absence' : ''}`}>{dayStatus}</span>}
              </div>
              {dayEvents?.map(event => <button type="button" className="month-calendar-entry my-calendar-event" key={event.id} onClick={() => setSelectedEvent(event)}>
                <time>{calendarTimeLabel(event.startMinute)}</time> {event.title}
              </button>)}
            </section>;
          })}
          </div>
        </div>
      </>)}
    {monthActive && selectedEvent && <CalendarEventDetails event={selectedEvent}
      predecessorTitle={events.data?.find(event => event.id === selectedEvent.predecessorId)?.title}
      onClose={() => setSelectedEvent(undefined)} />}
  </div>;
}
