import { ChevronLeft, ChevronRight } from '../icons';

export function CalendarPagination({ period, previous, next, today, current, disabled }: {
  period: 'week' | 'month';
  previous?: () => void;
  next?: () => void;
  today: () => void;
  current: boolean;
  disabled?: boolean;
}) {
  const labels = period === 'week'
    ? ['Предыдущая неделя', 'Следующая неделя', 'Перейти к неделе']
    : ['Предыдущий месяц', 'Следующий месяц', 'Перейти к месяцу'];

  return <div className="calendar-pagination" role="group" aria-label={labels[2]}>
    <button type="button" disabled={disabled || !previous} aria-label={labels[0]} onClick={previous}><ChevronLeft size={18} /></button>
    <button type="button" disabled={disabled || !next} aria-label={labels[1]} onClick={next}><ChevronRight size={18} /></button>
    <button type="button" className="calendar-today" disabled={disabled} aria-disabled={current || undefined}
      onClick={() => { if (!current) today(); }}>Сегодня</button>
  </div>;
}
