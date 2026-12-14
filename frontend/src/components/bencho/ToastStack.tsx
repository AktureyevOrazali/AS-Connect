import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { CircleCheck, Info, X } from 'lucide-react';

export type Toast = { id: string; title: string; body: string; href?: string; kind?: 'info' | 'success' };
// Adapted from Bencho Toast stack, MIT. See THIRD_PARTY_NOTICES.md.
export function ToastStack({ items, onDismiss, onNavigate }: { items: Toast[]; onDismiss: (id: string) => void; onNavigate: (href: string) => void }) {
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const reduced = useReducedMotion();
  const shown = items.slice(0, 3);
  const dismiss = items[0]?.id;
  useEffect(() => {
    if (!dismiss || open || hovered || focused) return;
    const timer = window.setTimeout(() => onDismiss(dismiss), 8000);
    return () => window.clearTimeout(timer);
  }, [dismiss, open, hovered, focused, onDismiss]);
  return <aside className="bencho-toasts" aria-label="Новые уведомления" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onFocus={() => setFocused(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }} style={{ height: shown.length ? open ? shown.length * 100 + 24 : 124 : 0 }}>
    <span className="bencho-sr" role="status">{items.length ? `Уведомлений: ${items.length}. ${items[0].title}. ${items[0].body}` : ''}</span>
    {shown.length > 1 && <button type="button" className="bencho-toast-expand" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Свернуть' : `Показать ${shown.length}`}</button>}
    <AnimatePresence>{shown.map((toast, index) => <motion.div key={toast.id} className="bencho-toast" style={{ zIndex: 3 - index }} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0, y: open ? -index * 100 : -index * 8, scale: open ? 1 : 1 - index * .04 }} exit={{ opacity: 0, x: 40 }} transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 34 }} inert={!open && index > 0}>
      {toast.kind === 'success' ? <CircleCheck size={19} /> : <Info size={19} />}
      <div><b>{toast.title}</b><p>{toast.body}</p>{toast.href && <button type="button" className="link" onClick={() => { onNavigate(toast.href!); onDismiss(toast.id); }}>Открыть</button>}</div>
      <button type="button" className="bencho-toast-close" aria-label={`Скрыть: ${toast.title}`} onClick={() => onDismiss(toast.id)}><X size={16} /></button>
    </motion.div>)}</AnimatePresence>
  </aside>;
}
