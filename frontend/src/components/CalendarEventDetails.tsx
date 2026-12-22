import type { CalendarEvent } from '../api/planning';
import { CalendarDays, Clock, Link2, Pencil } from '../icons';
import { ActionButton } from './ActionButton';
import { DialogShell } from './DialogShell';

const fullDate = new Intl.DateTimeFormat('ru-RU', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
});

export function calendarTimeLabel(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export function CalendarEventDetails({ event, predecessorTitle, onClose, onEdit }: {
  event: CalendarEvent;
  predecessorTitle?: string;
  onClose: () => void;
  onEdit?: () => void;
}) {
  return <DialogShell isOpen title={event.title} onClose={onClose} className="calendar-event-dialog calendar-event-detail">
    <div className="modal-body">
      <dl className="calendar-event-summary">
        <div className="calendar-event-summary-date">
          <dt><CalendarDays size={15} aria-hidden="true" />Дата</dt>
          <dd><time dateTime={event.day}>{fullDate.format(new Date(`${event.day}T00:00:00Z`))}</time></dd>
        </div>
        <div>
          <dt><Clock size={15} aria-hidden="true" />Время</dt>
          <dd>{calendarTimeLabel(event.startMinute)}–{calendarTimeLabel(event.endMinute)}</dd>
        </div>
        <div><dt>Длительность</dt><dd>{event.endMinute - event.startMinute} мин</dd></div>
        {event.predecessorId && <div className="calendar-event-summary-link">
          <dt><Link2 size={15} aria-hidden="true" />Связь</dt>
          <dd>{predecessorTitle ? `После «${predecessorTitle}»` : 'Зависит от предыдущего события'}</dd>
        </div>}
      </dl>
    </div>
    {onEdit && <div className="modal-foot">
      <ActionButton type="button" icon={<Pencil size={16} />} className="btn btn-light" onClick={onEdit}>Редактировать</ActionButton>
    </div>}
  </DialogShell>;
}
