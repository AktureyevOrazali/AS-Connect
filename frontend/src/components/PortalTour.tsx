import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, X } from '../icons';
import { useStageFocus } from '../hooks/useStageFocus';
import { useSurfaceExit } from '../hooks/useSurfaceExit';
import './PortalTour.css';

export type PortalTourStep = { route: string; anchor: string; title: string; text: string };

export function PortalTour({ steps, onClose }: { steps: PortalTourStep[]; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const [target, setTarget] = useState<{ index: number; rect: DOMRect }>();
  const id = useId();
  const layer = useRef<HTMLDivElement>(null);
  const layerRef = useSurfaceExit(layer, 'tour');
  const dialog = useRef<HTMLElement>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const step = steps[index];

  useStageFocus(true, layer, dialog, onClose, () => document.querySelector<HTMLElement>('[data-tour="help"]'));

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
        else setTarget(undefined);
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
  const nearTop = rect && rect.top + rect.height / 2 < window.innerHeight / 2;
  const position = rect ? nearTop ? 'after' : 'before' : 'center';
  const placement = rect ? {
    '--tour-left': `${rect.left}px`,
    '--tour-inset': `${nearTop ? rect.bottom + 13 : window.innerHeight - rect.top + 13}px`,
  } as CSSProperties : undefined;
  return createPortal(<div ref={layerRef} className="portal-tour stage-focus" data-position={position}>
    {rect ? <div className="portal-tour-spotlight" style={{ left: rect.left - 5, top: rect.top - 5, width: rect.width + 10, height: rect.height + 10 }} aria-hidden="true" /> : <div className="portal-tour-shade" aria-hidden="true" />}
    <section ref={dialog} className="portal-tour-card" role="dialog" aria-labelledby={`${id}-title`} aria-describedby={`${id}-text`} tabIndex={-1}
      style={placement}>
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
