import type { Document } from '../api/documents';
import { portalDate } from '../utils/analytics';
import { formatDate } from '../utils/format';
import { documentTitle } from '../utils/documentSubjects';
import { tripPeriod } from '../utils/tripCalendar';
import { calendarMonthDays } from '../utils/calendarMonth';
import '../styles/calendar-month.css';
import '../styles/trip-calendar.css';

export function TripCalendar({ documents, onOpen, month }: { month: string; documents: Document[]; onOpen: (document: Document) => void }) {
  const today = portalDate();
  const days = calendarMonthDays(month);
  const dated = documents.flatMap(document => {
    const period = tripPeriod(document);
    return period ? [{ document, ...period }] : [];
  }).sort((a, b) => a.start.localeCompare(b.start) || a.document.id.localeCompare(b.document.id));
  const monthTrips = dated.filter(trip => trip.start <= `${month}-31` && trip.end >= `${month}-01`);
  return <section className="trip-calendar" aria-label="График командировок" data-empty={!monthTrips.length}>
    <div className="month-calendar-scroll" tabIndex={0} role="region" aria-label="Календарь командировок, прокручивается по горизонтали">
      <div className="month-calendar-grid">
        {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(day => <div className="month-calendar-weekday" key={day}>{day}</div>)}
        {days.map((day, index) => <div key={day} className={`month-calendar-day${day.slice(0, 7) !== month ? ' is-outside' : ''}${index % 7 > 4 ? ' is-weekend' : ''}${day === today ? ' is-today' : ''}`}>
          <time className="month-calendar-date" dateTime={day} aria-current={day === today ? 'date' : undefined}>{Number(day.slice(8))}</time>
          {dated.filter(trip => trip.start <= day && trip.end >= day).map(({ document, start, end }) => <button type="button" key={document.id} className={`month-calendar-entry trip-calendar-event${document.rejected || document.status === 'Отклонено' ? ' is-rejected' : ['Подписан', 'Завершено'].includes(document.status) ? ' is-approved' : ''}`} onClick={() => onOpen(document)} title={`${documentTitle(document)} · ${formatDate(start)} — ${formatDate(end)} · ${document.status}`}>
            <strong>{document.destination || documentTitle(document)}</strong>
            <span>{document.person?.name || document.department?.name || 'Участники в документе'}</span>
          </button>)}
        </div>)}
      </div>
    </div>
    <div className="month-calendar-agenda" aria-label="Командировки выбранного месяца">
      {monthTrips.map(({ document, start, end }) => <button type="button" className="month-agenda-item" key={document.id} onClick={() => onOpen(document)}>
        <span>{formatDate(start)} — {formatDate(end)}</span>
        <strong>{document.destination || documentTitle(document)}</strong>
        <span>{document.person?.name || document.department?.name || 'Участники в документе'}</span>
        <small>{document.status}</small>
      </button>)}
    </div>
    {!monthTrips.length && <p className="trip-calendar-note">В этом месяце командировок по выбранным фильтрам нет.</p>}
    {documents.length > dated.length && <p className="trip-calendar-note">Без корректного периода: {documents.length - dated.length}. Эти поездки доступны в списке.</p>}
    <footer className="trip-calendar-legend"><strong>Поездок за месяц: {monthTrips.length}</strong><span><i />На согласовании / черновик</span><span><i className="is-approved" />Подписана / завершена</span><span><i className="is-rejected" />Отклонена</span></footer>
  </section>;
}
