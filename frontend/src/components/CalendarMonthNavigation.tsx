import { portalDate } from '../utils/analytics';
import { shiftCalendarMonth } from '../utils/calendarMonth';
import { CalendarPagination } from './CalendarPagination';

export function CalendarMonthNavigation({ month, onMonthChange, label, max = '2100-12' }: {
  month: string;
  onMonthChange: (month: string) => void;
  label: string;
  max?: string;
}) {
  const currentMonth = portalDate().slice(0, 7);
  return <div className="calendar-toolbar-period calendar-month-period">
    <input className="calendar-month-input" aria-label={label} type="month" min="1900-01" max={max} value={month} onChange={event => onMonthChange(event.target.value)} />
    <CalendarPagination period="month" previous={month > '1900-01' ? () => onMonthChange(shiftCalendarMonth(month, -1)) : undefined}
      next={month < max ? () => onMonthChange(shiftCalendarMonth(month, 1)) : undefined}
      today={() => onMonthChange(currentMonth)} current={month === currentMonth} />
  </div>;
}
