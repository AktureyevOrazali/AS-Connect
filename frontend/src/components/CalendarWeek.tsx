import { useEffectEvent, useId, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { motion, useReducedMotion } from 'framer-motion';
import { planningApi, type CalendarEvent, type CalendarEventDraft, type CalendarEventRevision } from '../api/planning';
import { Check, ChevronRight, Link2, Plus } from '../icons';
import { ActionButton } from './ActionButton';
import { DialogShell } from './DialogShell';
import { LoadingSkeleton } from './LoadingSkeleton';
import { CalendarEventDetails, calendarTimeLabel } from './CalendarEventDetails';
import { dateAt, earliestDay, latestDay, mondayOf, shiftDay } from '../utils/calendarWeek';
import './CalendarWeek.css';

const step = 15;
const dayEnd = 24 * 60;
const minuteMs = 60_000;
const hourHeight = 56;
const pixelsPerMinute = hourHeight / 60;
const hours = Array.from({ length: 24 }, (_, hour) => hour * 60);
const shortDay = new Intl.DateTimeFormat('ru-RU', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const weekday = new Intl.DateTimeFormat('ru-RU', { weekday: 'short', timeZone: 'UTC' });

function interval({ startMinute, endMinute }: CalendarEventDraft) {
  return `${calendarTimeLabel(startMinute)}–${calendarTimeLabel(endMinute)}`;
}

function draftOf({ title, day, startMinute, endMinute, predecessorId }: CalendarEventDraft): CalendarEventDraft {
  return { title, day, startMinute, endMinute, predecessorId };
}

function linkedUpdates(events: CalendarEvent[], original: CalendarEvent, next: CalendarEventDraft) {
  const changed = [{
    ...original,
    ...next,
    predecessorId: next.predecessorId === undefined ? original.predecessorId : next.predecessorId,
  }];
  const delta = (+dateAt(next.day) - +dateAt(original.day)) / minuteMs + next.endMinute - original.endMinute;
  if (delta === 0) return changed;
  const byPredecessor = new Map<string, CalendarEvent[]>();
  for (const event of events) {
    if (!event.predecessorId) continue;
    const followers = byPredecessor.get(event.predecessorId);
    if (followers) followers.push(event);
    else byPredecessor.set(event.predecessorId, [event]);
  }
  for (const event of changed) {
    for (const follower of byPredecessor.get(event.id) ?? []) {
      const start = +dateAt(follower.day) / minuteMs + follower.startMinute + delta;
      const midnight = Math.floor(start / dayEnd) * dayEnd;
      const day = new Date(midnight * minuteMs).toISOString().slice(0, 10);
      const startMinute = start - midnight;
      const endMinute = startMinute + follower.endMinute - follower.startMinute;
      if (endMinute > dayEnd || day < earliestDay || day > latestDay) return;
      changed.push({ ...follower, day, startMinute, endMinute });
    }
  }
  return changed;
}

function replaceEvents(events: CalendarEvent[], ids: Set<string>, replacements: CalendarEvent[]) {
  return [...events.filter(event => !ids.has(event.id)), ...replacements];
}

function layoutEvents(events: CalendarEvent[]) {
  const groups: { entries: { event: CalendarEvent; lane: number }[]; laneEnds: number[]; end: number }[] = [];
  for (const event of [...events].sort((a, b) => a.startMinute - b.startMinute || b.endMinute - a.endMinute)) {
    let group = groups.at(-1);
    if (!group || event.startMinute >= group.end) {
      group = { entries: [], laneEnds: [], end: event.endMinute };
      groups.push(group);
    }
    const available = group.laneEnds.findIndex(end => end <= event.startMinute);
    const lane = available < 0 ? group.laneEnds.length : available;
    group.laneEnds[lane] = event.endMinute;
    group.end = Math.max(group.end, event.endMinute);
    group.entries.push({ event, lane });
  }
  return groups.flatMap(({ entries, laneEnds }) => entries.map(entry => ({ ...entry, lanes: laneEnds.length })));
}

type Gesture = {
  id: number;
  mode: 'move' | 'resize';
  event: CalendarEvent;
  x: number;
  y: number;
  scrollTop: number;
  active: boolean;
};
type Preview = { id: string; draft: CalendarEventDraft };
type Undo = { saved: CalendarEvent; previous: CalendarEventDraft; followers: CalendarEventRevision[] };
type Editor = { day: string; event?: CalendarEvent; startMinute?: number };

export function CalendarWeek({ week, today, userId, agenda, onWeekChange, busy, setBusy }: {
  week: string; today: string; userId: string; agenda: boolean; onWeekChange: (date: string) => void;
  busy: boolean; setBusy: (busy: boolean) => void;
}) {
  const cache = useQueryClient();
  const reduced = useReducedMotion();
  const key = ['calendar-events', userId, week];
  const query = useQuery({ queryKey: key, queryFn: () => planningApi.calendarEvents({ week }), refetchInterval: 15000 });
  const [editor, setEditor] = useState<Editor>();
  const [selected, setSelected] = useState<CalendarEvent>();
  const [predecessorId, setPredecessorId] = useState('');
  const [editorStart, setEditorStart] = useState('09:00');
  const [editorDuration, setEditorDuration] = useState('60');
  const scheduleId = useId();
  const [preview, setPreview] = useState<Preview>();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [undo, setUndo] = useState<Undo>();
  const [deleting, setDeleting] = useState(false);
  const [revealEvent, setRevealEvent] = useState<string>();
  const scroller = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const saving = useRef(false);
  const days = Array.from({ length: 7 }, (_, index) => shiftDay(week, index));
  const events = query.data ?? [];
  const nextWeek = shiftDay(week, 7);
  const adjacent = useQuery({
    queryKey: ['calendar-events', userId, nextWeek],
    queryFn: () => planningApi.calendarEvents({ week: nextWeek }),
    enabled: !!preview && nextWeek <= latestDay,
    staleTime: 15000,
  });
  const preceding = useQuery({
    queryKey: ['calendar-events', userId, 'preceding', editor?.day, editor?.event?.id],
    queryFn: () => planningApi.calendarPredecessors(editor!.day, editor?.event?.id),
    enabled: !!editor && /^\d{4}-\d{2}-\d{2}$/.test(editor.day) && editor.day >= earliestDay && editor.day <= latestDay,
  });
  const [editorHour, editorMinute] = editorStart.split(':').map(Number);
  const editorStartMinute = editorHour * 60 + editorMinute;
  const editorEndMinute = editorStartMinute + Number(editorDuration);
  const hasEndTime = Number(editorDuration) >= step && editorEndMinute <= dayEnd;
  const predecessorOptions = preceding.data?.filter(event => event.id === predecessorId || (editor &&
    +dateAt(event.day) + event.endMinute * minuteMs <= +dateAt(editor.day) + editorStartMinute * minuteMs));
  const original = preview && events.find(event => event.id === preview.id);
  const provisional = original && preview ? linkedUpdates([...events, ...(adjacent.data ?? [])], original, preview.draft) : undefined;
  const previewIds = new Set(provisional?.map(event => event.id));
  const visible = provisional ? replaceEvents(events, previewIds, provisional) : events;
  const positions = new Map<string, { event: CalendarEvent; x: number }>();
  const dayLayouts = days.map((day, index) => {
    const items = layoutEvents(visible.filter(event => event.day === day));
    for (const { event, lane, lanes } of items) {
      positions.set(event.id, { event, x: 100 * (index + (lane + 0.5) / lanes) });
    }
    return { day, items };
  });
  const isCurrentWeek = days.includes(today);
  const hasEvents = events.some(event => days.includes(event.day));

  const positionWeek = useEffectEvent(() => {
    const element = scroller.current;
    if (!element) return;
    const weekEvents = (query.data ?? []).filter(event => days.includes(event.day));
    const firstMinute = weekEvents.length ? Math.min(...weekEvents.map(event => event.startMinute)) : 9 * 60;
    const firstDay = weekEvents.map(event => event.day).sort()[0] ?? (isCurrentWeek ? today : week);
    const column = element.querySelector<HTMLElement>(`[data-calendar-day="${firstDay}"]`);
    const ruler = element.querySelector<HTMLElement>('.calendar-week-hours');
    const firstHour = Math.floor(firstMinute / 60);
    element.scrollTop = Math.max(0, firstHour >= 17 ? firstHour - 2 : Math.min(8, firstHour - 1)) * hourHeight;
    element.scrollLeft = column && ruler ? column.offsetLeft - ruler.offsetWidth : 0;
  });
  useLayoutEffect(() => { positionWeek(); }, [agenda, week, query.isPending, query.isError]);

  useLayoutEffect(() => {
    if (!revealEvent || !query.data?.some(event => event.id === revealEvent)) return;
    scroller.current?.querySelector(`[data-event-id="${CSS.escape(revealEvent)}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    setRevealEvent(undefined);
  }, [query.data, revealEvent]);

  function start(event: PointerEvent<HTMLElement>, item: CalendarEvent, mode: Gesture['mode']) {
    if (event.button !== 0 || !event.isPrimary || saving.current) return;
    const track = event.currentTarget.closest('.calendar-week-track');
    if (!track || !scroller.current) return;
    (mode === 'move' ? event.currentTarget : scroller.current).focus({ preventScroll: true });
    scroller.current.setPointerCapture(event.pointerId);
    gesture.current = {
      id: event.pointerId, mode, event: item,
      x: event.clientX, y: event.clientY, scrollTop: scroller.current.scrollTop, active: false,
    };
  }

  function measure(event: PointerEvent<HTMLDivElement>, active: Gesture): CalendarEventDraft | undefined {
    const diff = event.clientY - active.y + event.currentTarget.scrollTop - active.scrollTop;
    if (!active.active && Math.hypot(event.clientX - active.x, diff) < 5) return;
    active.active = true;
    const offset = Math.round(diff / pixelsPerMinute / step) * step;
    const current = draftOf(active.event);
    if (active.mode === 'resize') {
      return { ...current, endMinute: Math.max(current.startMinute + step, Math.min(dayEnd, current.endMinute + offset)) };
    }
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-calendar-day]');
    const day = target?.dataset.calendarDay;
    if (!day) return;
    const duration = current.endMinute - current.startMinute;
    const startMinute = Math.max(0, Math.min(dayEnd - duration, current.startMinute + offset));
    return { ...current, day, startMinute, endMinute: startMinute + duration };
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current;
    if (!active || event.pointerId !== active.id) return;
    const draft = measure(event, active);
    setPreview(previous => draft && previous?.draft.day === draft.day && previous.draft.startMinute === draft.startMinute && previous.draft.endMinute === draft.endMinute
      ? previous : draft && { id: active.event.id, draft });
  }

  function cancelGesture() {
    const id = gesture.current?.id;
    gesture.current = null;
    if (id !== undefined && scroller.current?.hasPointerCapture(id)) scroller.current.releasePointerCapture(id);
    setPreview(undefined);
  }

  function pointerUp(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current;
    if (!active || event.pointerId !== active.id) return;
    const next = measure(event, active);
    cancelGesture();
    if (!active.active) {
      if (active.mode === 'move') setSelected(active.event);
    } else if (next) {
      const { day, startMinute, endMinute } = active.event;
      if (next.day !== day || next.startMinute !== startMinute || next.endMinute !== endMinute)
        void save(next, active.event);
    }
  }

  function openEditor(value: Editor) {
    setSelected(undefined);
    setError('');
    setDeleting(false);
    setPredecessorId(value.event?.predecessorId ?? '');
    const start = value.event?.startMinute ?? value.startMinute ?? 540;
    setEditorStart(calendarTimeLabel(start));
    setEditorDuration(String(value.event ? value.event.endMinute - start : Math.min(60, dayEnd - start)));
    setEditor(value);
  }

  function closeEditor() {
    if (!saving.current) {
      setEditor(undefined);
      setError('');
    }
  }

  async function mutate(action: () => Promise<void>) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await cache.cancelQueries({ queryKey: key });
      await action();
      setEditor(undefined);
    } catch (failure) {
      const detail = isAxiosError<{ message?: string }>(failure) ? failure.response?.data?.message : undefined;
      setError(typeof detail === 'string' ? detail : 'Не удалось сохранить изменения');
    } finally {
      saving.current = false;
      setBusy(false);
      void cache.invalidateQueries({ queryKey: ['calendar-events', userId] });
    }
  }

  function updateWeek(ids: Set<string>, replacements: CalendarEvent[] = []) {
    cache.setQueryData<CalendarEvent[]>(key, items =>
      replaceEvents(items ?? [], ids, replacements.filter(event => days.includes(event.day))));
  }

  function save(draft: CalendarEventDraft, original?: CalendarEvent, expectedFollowers?: CalendarEventRevision[]) {
    return mutate(async () => {
      if (!original) {
        const created = await planningApi.createCalendarEvent(draft);
        updateWeek(new Set([created.id]), [created]);
        setRevealEvent(created.id);
        setMessage('Событие создано');
        if (!days.includes(created.day)) onWeekChange(mondayOf(created.day));
        return;
      }
      const before = cache.getQueryData<CalendarEvent[]>(key) ?? [];
      const cachedNext = cache.getQueryData<CalendarEvent[]>(['calendar-events', userId, nextWeek]) ?? [];
      const optimistic = linkedUpdates([...before, ...cachedNext], original, draft);
      if (optimistic) updateWeek(new Set(optimistic.map(event => event.id)), optimistic);
      try {
        const { event: saved, shifted } = await planningApi.updateCalendarEvent(original.id, draft, original.revision, expectedFollowers);
        const changed = [saved, ...shifted];
        updateWeek(new Set(changed.map(event => event.id)), changed);
        setUndo(expectedFollowers ? undefined : {
          saved, previous: draftOf(original), followers: shifted.map(({ id, revision }) => ({ id, revision })),
        });
        setMessage(expectedFollowers ? 'Изменение отменено' : shifted.length ? `Сдвинуто связанных событий: ${shifted.length}` : 'Событие обновлено');
        if (!days.includes(saved.day)) onWeekChange(mondayOf(saved.day));
      } catch (failure) {
        cache.setQueryData(key, before);
        if (expectedFollowers && isAxiosError(failure) && failure.response?.status === 409) setUndo(undefined);
        throw failure;
      }
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || deleting) return;
    const fields = new FormData(event.currentTarget);
    const [hours, minutes] = String(fields.get('start')).split(':').map(Number);
    const startMinute = hours * 60 + minutes;
    const draft = { title: String(fields.get('title')).trim(), day: String(fields.get('day')), startMinute, endMinute: startMinute + Number(fields.get('duration')), predecessorId: predecessorId || null };
    if (!draft.title || draft.endMinute > dayEnd) {
      setError(draft.title ? 'Событие должно закончиться в тот же день' : 'Введите название события');
      return;
    }
    void save(draft, editor.event);
  }

  function remove(event: CalendarEvent) {
    void mutate(async () => {
      await planningApi.deleteCalendarEvent(event.id, event.revision);
      updateWeek(new Set([event.id]));
      if (undo?.saved.id === event.id) setUndo(undefined);
      setMessage('Событие удалено');
    });
  }

  return <section className="calendar-week" aria-label="План на неделю">
    <div className="calendar-week-feedback">
      <span role="status">{message}</span>
      {undo && <button type="button" className="btn btn-light" disabled={busy} onClick={() => void save(undo.previous, undo.saved, undo.followers)}>Отменить изменение</button>}
      {error && !editor && <span role="alert">{error}</span>}
    </div>
    {query.isPending ? <LoadingSkeleton variant="calendar" rows={4} label="Загрузка событий" /> : query.isError && !query.data ?
      <div role="alert">Не удалось загрузить события. <button className="btn btn-light" onClick={() => void query.refetch()}>Повторить</button></div> :
      agenda ? (
        hasEvents ? <div className="calendar-agenda">
          {days.map(day => {
            const entries = events.filter(event => event.day === day).sort((a, b) => a.startMinute - b.startMinute);
            return entries.length > 0 && <section key={day}>
              <h3>{shortDay.format(dateAt(day))}</h3>
              <ul>{entries.map(event => <li key={event.id}>
                <button type="button" disabled={busy} onClick={() => setSelected(event)}>
                  <span>{interval(event)}</span><strong>{event.title}</strong><ChevronRight size={15} aria-hidden="true" />
                </button>
              </li>)}</ul>
            </section>;
          })}
        </div> : <p className="calendar-agenda-empty">На этой неделе нет событий</p>
      ) :
      <div ref={scroller} className="calendar-week-scroll" aria-label="Шкала времени в часовом поясе портала" role="region" tabIndex={0}
        onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={cancelGesture} onLostPointerCapture={cancelGesture}
        onKeyDown={event => { if (event.key === 'Escape' && gesture.current) cancelGesture(); }}>
        <div className="calendar-week-timeline" style={{ '--calendar-hour-height': `${hourHeight}px` } as CSSProperties}>
          <div className="calendar-week-days" role="group" aria-label="Дни недели">
            <span className="calendar-week-corner">Время</span>
            {days.map((day, index) => <div key={day} className="calendar-week-day" data-weekend={index >= 5 || undefined} data-today={day === today || undefined}>
              <time dateTime={day} aria-label={shortDay.format(dateAt(day))} aria-current={day === today ? 'date' : undefined}>
                <span>{weekday.format(dateAt(day))}</span><strong>{Number(day.slice(8))}</strong>
              </time>
              <button type="button" className="calendar-add-day" disabled={busy || day < earliestDay || day > latestDay}
                aria-label={`Добавить событие, ${shortDay.format(dateAt(day))}`} onClick={() => openEditor({ day })}>
                <Plus size={16} aria-hidden="true" />
              </button>
            </div>)}
          </div>
          <div className="calendar-week-body">
            <div className="calendar-week-hours" aria-hidden="true">{hours.map(minute => <span key={minute}>{calendarTimeLabel(minute)}</span>)}</div>
            <svg className="calendar-week-links" viewBox={`0 0 700 ${dayEnd}`} preserveAspectRatio="none" aria-hidden="true">
              {[...positions.values()].map(({ event, x }) => {
                const predecessor = event.predecessorId && positions.get(event.predecessorId);
                if (!predecessor) return null;
                const start = predecessor.event.endMinute;
                const end = event.startMinute;
                const middle = (start + end) / 2;
                const path = `M ${predecessor.x},${start} V ${middle} H ${x} V ${end}`;
                return <motion.path key={event.id} d={path} initial={false} animate={reduced ? undefined : { d: path }}
                  transition={{ duration: 0.16 }} data-active={previewIds.has(event.id) || undefined} />;
              })}
            </svg>
            {dayLayouts.map(({ day, items }, index) => {
              const allowed = day >= earliestDay && day <= latestDay;
              return <div className="calendar-week-track" data-calendar-day={allowed ? day : undefined} data-today={day === today || undefined}
                data-weekend={index >= 5 || undefined} key={day} onClick={click => {
                  if (!allowed || busy || click.target !== click.currentTarget) return;
                  const offset = (click.clientY - click.currentTarget.getBoundingClientRect().top) / pixelsPerMinute;
                  openEditor({ day, startMinute: Math.max(0, Math.min(dayEnd - step, Math.floor(offset / step) * step)) });
                }}>
                  {items.map(({ event, lane, lanes }) => <motion.div key={event.id} layout={!reduced && 'position'} layoutId={reduced ? undefined : event.id}
                    transition={{ layout: { type: 'spring', stiffness: 420, damping: 36 } }}
                    className={`calendar-week-event${previewIds.has(event.id) ? ' calendar-week-preview' : ''}`}
                    data-event-id={event.id} data-short={event.endMinute - event.startMinute < 45 || undefined}
                    style={{ top: event.startMinute * pixelsPerMinute, height: (event.endMinute - event.startMinute) * pixelsPerMinute,
                      left: `calc(${100 * lane / lanes}% + 2px)`, width: `max(0px, calc(${100 / lanes}% - 4px))` }}>
                    <button type="button" className="calendar-week-event-open" disabled={busy} title={`${event.title}, ${interval(event)}`}
                      aria-label={`Открыть событие «${event.title}», ${interval(event)}`}
                      onPointerDown={pointer => start(pointer, event, 'move')}
                      onClick={click => { if (click.detail === 0) setSelected(event); }}>
                      <strong>{event.predecessorId && <Link2 size={12} aria-hidden="true" />} {event.title}</strong><small>{interval(event)}</small>
                    </button>
                    <span className="calendar-week-resize" title="Изменить длительность" aria-hidden="true"
                      onPointerDown={pointer => start(pointer, event, 'resize')} />
                  </motion.div>)}
              </div>;
            })}
          </div>
        </div>
      </div>}
    {selected && <CalendarEventDetails event={events.find(item => item.id === selected.id) ?? selected}
      predecessorTitle={events.find(item => item.id === selected.predecessorId)?.title}
      onClose={() => setSelected(undefined)} onEdit={() => {
        const event = events.find(item => item.id === selected.id) ?? selected;
        openEditor({ day: event.day, event });
      }} />}
    {editor && <DialogShell isOpen title={editor.event ? 'Изменить событие' : 'Новое событие'} onClose={closeEditor} className="calendar-event-dialog">
      <form onSubmit={submit}>
        <div className="modal-body calendar-event-fields">
          <label>Название<input name="title" required maxLength={160} defaultValue={editor.event?.title} /></label>
          <fieldset className="calendar-event-schedule" aria-label="Время события">
            <label>Дата<input name="day" type="date" min={earliestDay} max={latestDay} required value={editor.day} onChange={event => setEditor({ ...editor, day: event.target.value })} /></label>
            <label>Начало<input id={scheduleId + '-start'} name="start" type="time" step={step * 60} required value={editorStart} onChange={event => setEditorStart(event.target.value)} /></label>
            <label>Длительность, мин<input id={scheduleId + '-duration'} name="duration" type="number" step={step} min={step} max={dayEnd} required value={editorDuration} onChange={event => setEditorDuration(event.target.value)} /></label>
            <div className="calendar-event-end">
              <label htmlFor={scheduleId + '-end'}>Окончание</label>
              <output id={scheduleId + '-end'} htmlFor={scheduleId + '-start ' + scheduleId + '-duration'}>{hasEndTime ? calendarTimeLabel(editorEndMinute) : '—'}</output>
            </div>
          </fieldset>
          <label>
            <span className="calendar-event-field-label"><Link2 size={15} aria-hidden="true" />После события</span>
            <select value={predecessorId} onChange={event => setPredecessorId(event.target.value)}>
              <option value="">Без связи</option>
              {predecessorId && !predecessorOptions?.some(event => event.id === predecessorId) && <option value={predecessorId}>Текущее предыдущее событие</option>}
              {predecessorOptions?.map(event => <option value={event.id} key={event.id}>
                {shortDay.format(dateAt(event.day))}, {interval(event)} · {event.title}
              </option>)}
            </select>
          </label>
          {preceding.isError && <p className="calendar-event-message" role="alert">Не удалось загрузить предыдущие события.</p>}
          {error && <p className="calendar-event-message" role="alert">{error}</p>}
          {deleting && <p className="calendar-event-message">Удалить это событие?</p>}
        </div>
        <div className="modal-foot">
          {deleting ? <>
            <button className="btn btn-light" type="button" disabled={busy} onClick={() => setDeleting(false)}>Назад</button>
            <button className="btn btn-danger" type="button" disabled={busy} onClick={() => remove(editor.event!)}>Подтвердить удаление</button>
          </> : <>
            {editor.event && <button className="btn btn-light calendar-event-delete" type="button" disabled={busy} onClick={() => setDeleting(true)}>Удалить</button>}
            <button className="btn btn-light" type="button" disabled={busy} onClick={closeEditor}>Отмена</button>
            <ActionButton icon={<Check size={16} />} className="btn btn-primary" type="submit" disabled={busy}>Сохранить</ActionButton>
          </>}
        </div>
      </form>
    </DialogShell>}
  </section>;
}
