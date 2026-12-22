import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, CircleCheck, Info, X } from '../../icons';
import { Link } from 'react-router-dom';

export type Toast = { id: string; title: string; body: string; href: string; kind?: 'info' | 'success' };
// Adapted from Bencho Toast stack, MIT. See THIRD_PARTY_NOTICES.md.
export function ToastStack({ items, onDismiss, onOpen }: { items: Toast[]; onDismiss: (id: string) => void; onOpen: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const listId = useId();
  const stack = useRef<HTMLElement>(null);
  const restoreFocus = useRef(false);
  const first = items[0];
  const shown = open ? items : items.slice(0, 1);
  const timerId = first?.id;

  useEffect(() => {
    if (!timerId || open || hovered || focused) return;
    const timer = window.setTimeout(() => onDismiss(timerId), 8000);
    return () => window.clearTimeout(timer);
  }, [timerId, open, hovered, focused, onDismiss]);

  useLayoutEffect(() => {
    if (!items.length) {
      setOpen(false);
      setHovered(false);
      setFocused(false);
    }
    if (!restoreFocus.current) return;
    restoreFocus.current = false;
    stack.current?.querySelector<HTMLButtonElement>('.bencho-toast-close')?.focus();
  }, [items]);

  function dismiss(id: string, keyboard = false) {
    restoreFocus.current = keyboard;
    setFocused(false);
    onDismiss(id);
  }

  return <aside ref={stack} className="bencho-toasts" aria-label="Новые уведомления"
    onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
    onFocus={() => setFocused(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
    <span className="bencho-sr" role="status">{first ? `${first.title}. ${first.body}` : ''}</span>
    {first && <>
      {(items.length > 1 || open) && <button type="button" className="bencho-toast-expand"
        aria-expanded={open} aria-controls={listId} onClick={() => setOpen(!open)}>
        {open ? 'Свернуть' : `Показать ещё ${items.length - 1}`}
        {open ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronUp size={15} aria-hidden="true" />}
      </button>}
      <ul id={listId} className="bencho-toast-list" data-expanded={open} data-stacked={!open && items.length > 1}>
        {shown.map(toast => <li key={toast.id} className="bencho-toast" data-kind={toast.kind}>
          <Link to={toast.href} className="bencho-toast-link" onClick={() => {
            dismiss(toast.id);
            onOpen(toast.id);
          }}>
            <span className="bencho-toast-icon" aria-hidden="true">
              {toast.kind === 'success' ? <CircleCheck size={17} /> : <Info size={17} />}
            </span>
            <div className="bencho-toast-copy">
              <b title={toast.title}>{toast.title}</b>
              {toast.body && <p title={toast.body}>{toast.body}</p>}
            </div>
          </Link>
          <button type="button" className="bencho-toast-close" aria-label={`Скрыть: ${toast.title}`}
            onClick={event => dismiss(toast.id, event.detail === 0)}><X size={17} aria-hidden="true" /></button>
        </li>)}
      </ul>
    </>}
  </aside>;
}
