import { useId, useRef, useState, type ReactNode } from 'react';
import { Download, MoreHorizontal } from '../icons';
import { ActionButton } from './ActionButton';
import { AnchoredPopup } from './AnchoredPopup';

interface DropdownMenuProps { open: boolean; onOpenChange: (open: boolean) => void; label: string; children: ReactNode; icon?: ReactNode; disabled?: boolean; showLabel?: boolean }

export function DropdownMenu({ open, onOpenChange, label, children, icon, disabled, showLabel = false }: DropdownMenuProps) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [initialFocus, setInitialFocus] = useState<'first' | 'last'>('first');
  return <>
    <ActionButton ref={trigger} disabled={disabled} type="button" className={showLabel ? 'btn btn-light dropdown-text-trigger' : 'btn btn-light'} aria-label={label}
      aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined}
      onClick={() => { setInitialFocus('first'); onOpenChange(!open); }}
      onKeyDown={event => {
        if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
          event.preventDefault();
          setInitialFocus(event.key === 'ArrowUp' ? 'last' : 'first');
          onOpenChange(true);
        }
      }}>{showLabel ? label : icon || (/выгруз/i.test(label) ? <Download size={18} /> : <MoreHorizontal size={18} />)}</ActionButton>
    {open && <AnchoredPopup anchor={trigger} initialFocus={initialFocus} onDismiss={() => onOpenChange(false)}
      id={id} role="menu" aria-label={label} className="ui-menu" onClick={event => {
        if (!(event.target instanceof Element) || !event.target.closest('button:not(:disabled), a[href]')) return;
        if (event.currentTarget.contains(document.activeElement)) trigger.current?.focus({ preventScroll: true });
        onOpenChange(false);
      }}>{children}</AnchoredPopup>}
  </>;
}
