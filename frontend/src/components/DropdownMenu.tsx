import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Download, MoreHorizontal } from '../icons';
import { ActionButton } from './ActionButton';
interface DropdownMenuProps { open: boolean; onOpenChange: (open: boolean) => void; label: string; children: ReactNode; icon?: ReactNode; disabled?: boolean }
export function DropdownMenu({ open, onOpenChange, label, children, icon, disabled }: DropdownMenuProps) {
  const id = useId(); const trigger = useRef<HTMLButtonElement>(null); const menu = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<CSSProperties>({ visibility: 'hidden' });
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = trigger.current?.getBoundingClientRect(); if (!rect) return;
      const width = Math.min(280, innerWidth - 24); const height = menu.current?.scrollHeight || 140;
      setPosition({ width, left: Math.max(12, Math.min(rect.right - width, innerWidth - width - 12)), top: rect.bottom + height + 20 > innerHeight ? Math.max(12, rect.top - height - 8) : rect.bottom + 8 });
    };
    place(); window.addEventListener('resize', place); window.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const items = () => Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled), a[href]') || []);
    menu.current?.querySelectorAll('button, a[href]').forEach(item => item.setAttribute('role', 'menuitem'));
    items()[0]?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => { if (!menu.current?.contains(event.target as Node) && !trigger.current?.contains(event.target as Node)) onOpenChange(false); };
    const keys = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); onOpenChange(false); trigger.current?.focus({ preventScroll: true }); }
      if (event.key === 'Tab') onOpenChange(false);
      if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
        event.preventDefault(); const list = items(); const current = list.indexOf(document.activeElement as HTMLButtonElement);
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? list.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
        list[next]?.focus();
      }
    };
    document.addEventListener('pointerdown', outside); document.addEventListener('keydown', keys, true);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', keys, true); };
  }, [open, onOpenChange]);
  return <>
    <ActionButton ref={trigger} disabled={disabled} type="button" className="btn btn-light" aria-label={label} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => onOpenChange(!open)} onKeyDown={(event) => { if (event.key === 'ArrowDown') { event.preventDefault(); onOpenChange(true); } }}>{icon || (/выгруз/i.test(label) ? <Download size={18} /> : <MoreHorizontal size={18} />)}</ActionButton>
    {open && createPortal(<div ref={menu} id={id} role="menu" aria-label={label} className="ui-menu" style={position} onClick={() => onOpenChange(false)}>{children}</div>, document.body)}
  </>;
}
