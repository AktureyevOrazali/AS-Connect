import { useState } from 'react';
import type { Document } from '../api/documents';
import { ChevronLeft, ChevronRight } from '../icons';
import { portalDate } from '../utils/analytics';
import { formatDate } from '../utils/format';
import { documentTitle } from '../utils/documentSubjects';
import { shiftTripMonth, tripCalendarDays, tripPeriod } from '../utils/tripCalendar';
import '../styles/trip-calendar.css';

export function TripCalendar({ documents, onOpen }: { documents: Document[]; onOpen: (document: Document) => void }) {
  const today = portalDate();
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const days = tripCalendarDays(month);
  const dated = documents.flatMap(document => {
    const period = tripPeriod(document);
    return period ? [{ document, ...period }] : [];
  }).sort((a, b) => a.start.localeCompare(b.start) || a.document.id.localeCompare(b.document.id));
  const monthTrips = dated.filter(trip => trip.start <= `${month}-31` && trip.end >= `${month}-01`);
  return <section className="personal-card trip-calendar" aria-label="График командировок" data-empty={!monthTrips.length}>
    <header>
      <div className="trip-calendar-count">Поездок: <b>{monthTrips.length}</b></div>
      <div className="trip-calendar-controls">
        <button type="button" className="btn btn-light" aria-label="Предыдущий месяц" disabled={month <= '2000-01'} onClick={() => setMonth(shiftTripMonth(month, -1))}><ChevronLeft size={16} /></button>
        <input aria-label="Месяц графика командировок" type="month" min="2000-01" max="2100-12" value={month} onChange={e => { if (/^(20\d{2}|2100)-(0[1-9]|1[0-2])$/.test(e.target.value)) setMonth(e.target.value); }} />
        <button type="button" className="btn btn-light" aria-label="Следующий месяц" disabled={month >= '2100-12'} onClick={() => setMonth(shiftTripMonth(month, 1))}><ChevronRight size={16} /></button>
        <button type="button" className="btn btn-light" onClick={() => setMonth(today.slice(0, 7))}>Сегодня</button>
      </div>
    </header>
    <div className="trip-calendar-scroll" tabIndex={0} role="region" aria-label="Календарь командировок, прокручивается по горизонтали">
      <div className="trip-calendar-grid">
        {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(day => <div className="trip-calendar-weekday" key={day}>{day}</div>)}
        {days.map((day, index) => <div key={day} className={`trip-calendar-day${day.slice(0, 7) !== month ? ' is-outside' : ''}${index % 7 > 4 ? ' is-weekend' : ''}${day === today ? ' is-today' : ''}`}>
          <time dateTime={day}>{Number(day.slice(8))}</time>
          {dated.filter(trip => trip.start <= day && trip.end >= day).map(({ document, start, end }) => <button type="button" key={document.id} className={`trip-calendar-event${document.rejected || document.status === 'Отклонено' ? ' is-rejected' : ['Подписан', 'Завершено'].includes(document.status) ? ' is-approved' : ''}`} onClick={() => onOpen(document)} title={`${documentTitle(document)} · ${formatDate(start)} — ${formatDate(end)} · ${document.status}`}>
            <strong>{document.destination || documentTitle(document)}</strong>
            <span>{document.person?.name || document.department?.name || 'Участники в документе'}</span>
            <small>{document.status} · {formatDate(start)} — {formatDate(end)}</small>
          </button>)}
        </div>)}
      </div>
    </div>
    <div className="trip-calendar-agenda" aria-label="Командировки выбранного месяца">
      {monthTrips.map(({ document, start, end }) => <button type="button" className="trip-agenda-item" key={document.id} onClick={() => onOpen(document)}>
        <span className="trip-agenda-period">{formatDate(start)} — {formatDate(end)}</span>
        <strong>{document.destination || documentTitle(document)}</strong>
        <span>{document.person?.name || document.department?.name || 'Участники в документе'}</span>
        <small>{document.status}</small>
      </button>)}
    </div>
    {!monthTrips.length && <p className="trip-calendar-note">В этом месяце командировок по выбранным фильтрам нет.</p>}
    {documents.length > dated.length && <p className="trip-calendar-note">Без корректного периода: {documents.length - dated.length}. Эти поездки доступны в списке.</p>}
    <footer className="trip-calendar-legend"><span><i />На согласовании / черновик</span><span><i className="is-approved" />Подписана / завершена</span><span><i className="is-rejected" />Отклонена</span></footer>
  </section>;
}
