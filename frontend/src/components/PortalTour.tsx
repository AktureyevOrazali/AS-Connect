import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, X } from '../icons';
import './PortalTour.css';

export type PortalTourStep = { route: string; anchor: string; title: string; text: string };

export function PortalTour({ steps, onClose }: { steps: PortalTourStep[]; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const [target, setTarget] = useState<{ index: number; rect: DOMRect }>();
  const id = useId();
  const dialog = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  const location = useLocation();
  const navigate = useNavigate();
  const step = steps[index];

  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    const root = document.getElementById('root');
    const previousInert = root?.inert;
    const previous = document.activeElement;
    if (root) root.inert = true;
    const keys = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); close.current(); }
      if (event.key !== 'Tab') return;
      const buttons = [...(dialog.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
      const first = buttons[0];
      const last = buttons.at(-1);
      if (document.activeElement === dialog.current || !dialog.current?.contains(document.activeElement) || (event.shiftKey ? document.activeElement === first : document.activeElement === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    };
    window.addEventListener('keydown', keys);
    return () => {
      if (root) root.inert = previousInert ?? false;
      window.removeEventListener('keydown', keys);
      const trigger = previous instanceof HTMLElement && root?.contains(previous) ? previous : root?.querySelector<HTMLElement>('[data-tour="help"]');
      trigger?.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (location.pathname + location.search !== step.route) navigate(step.route, { replace: true });
  }, [location.pathname, location.search, navigate, step.route]);

  useEffect(() => {
    dialog.current?.focus({ preventScroll: true });
    if (location.pathname + location.search !== step.route) return;
    let frame = 0;
    let element: HTMLElement | null = null;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const next = document.querySelector<HTMLElement>(`[data-tour="${step.anchor}"]`);
        if (next && next !== element && next.getClientRects().length) {
          element = next;
          element.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
        }
        const rect = next?.getBoundingClientRect();
        if (rect?.width && rect.height && rect.bottom > 0 && rect.top < window.innerHeight) setTarget({ index, rect });
      });
    };
    const observer = new MutationObserver(measure);
    const root = document.getElementById('root');
    if (root) observer.observe(root, { subtree: true, childList: true });
    const afterTransition = window.setTimeout(measure, 350);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    measure();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.clearTimeout(afterTransition);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [index, location.pathname, location.search, step.anchor, step.route]);

  const rect = target?.index === index ? target.rect : undefined;
  const nearTop = rect && rect.top < window.innerHeight / 2;
  return createPortal(<div className="portal-tour" data-position={nearTop ? 'after' : 'before'}>
    {rect ? <div className="portal-tour-spotlight" style={{ left: rect.left - 5, top: rect.top - 5, width: rect.width + 10, height: rect.height + 10 }} aria-hidden="true" /> : <div className="portal-tour-shade" aria-hidden="true" />}
    <section ref={dialog} className="portal-tour-card" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={`${id}-text`} tabIndex={-1}
      style={rect ? { left: Math.max(12, Math.min(rect.left, window.innerWidth - 372)), ...(nearTop ? { top: rect.bottom + 17 } : { bottom: window.innerHeight - rect.top + 17 }) } : undefined}>
      <div key={index} className="portal-tour-section">
        <header><span>Шаг {index + 1} из {steps.length}</span><button type="button" className="ui-icon-button" aria-label="Закрыть тур" onClick={onClose}><X size={17} /></button></header>
        <h2 id={`${id}-title`}>{step.title}</h2>
        <p id={`${id}-text`}>{step.text}</p>
        <footer>
          {index > 0 && <button type="button" className="btn btn-light" onClick={() => setIndex(index - 1)}><ArrowLeft size={15} /> Назад</button>}
          <button type="button" className="btn btn-primary" onClick={index + 1 === steps.length ? onClose : () => setIndex(index + 1)}>{index + 1 === steps.length ? 'Готово' : <>Далее <ArrowRight size={15} /></>}</button>
        </footer>
      </div>
    </section>
  </div>, document.body);
}
