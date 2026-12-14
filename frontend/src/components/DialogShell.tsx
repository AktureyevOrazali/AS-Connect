import { useEffect, useId, useRef, type CSSProperties, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { X } from '../icons';
import { DialogActionContext } from './DialogActionContext';

interface DialogShellProps {
  isOpen: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  contentRef?: Ref<HTMLDivElement>;
}

/** Shared overlay, focus management and header for every portal dialog. */
export function DialogShell({ isOpen, onClose, title, children, className = '', style, contentRef }: DialogShellProps) {
  const titleId = useId();
  const dialog = useRef<HTMLDivElement>(null);
  const closeHandler = useRef(onClose);
  useEffect(() => { closeHandler.current = onClose; }, [onClose]);
  useEffect(() => {
    if (!isOpen) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    const appRoot = document.getElementById('root');
    const previousInert = appRoot?.inert;
    if (appRoot) appRoot.inert = true;
    document.body.style.overflow = 'hidden';
    dialog.current?.focus({ preventScroll: true });
    const handleKey = (event: KeyboardEvent) => {
      const stack = document.querySelectorAll('.ui-dialog');
      if (stack[stack.length - 1] !== dialog.current) return;
      if (dialog.current?.querySelector('select:open')) return;
      if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); closeHandler.current(); }
      if (event.key === 'Tab') {
        const items = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], summary, [tabindex="0"]') || []).filter((item) => !item.hasAttribute('disabled') && item.getClientRects().length);
        const first = items[0]; const last = items[items.length - 1];
        if (!first) { event.preventDefault(); return; }
        if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last?.focus(); }
        if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog.current)) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => { document.body.style.overflow = previousOverflow; if (appRoot) appRoot.inert = previousInert ?? false; document.removeEventListener('keydown', handleKey); if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true }); };
  }, [isOpen]);
  if (!isOpen) return null;
  return createPortal(
    <DialogActionContext.Provider value={true}><div className="ui-dialog-overlay" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={(node) => { dialog.current = node; if (typeof contentRef === 'function') contentRef(node); else if (contentRef) contentRef.current = node; }} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className={`ui-dialog ${className}`} style={style}>
        <div className="ui-dialog-head">
          <div id={titleId} className="ui-dialog-title">{typeof title === 'string' ? <h3>{title}</h3> : title}</div>
          <button type="button" onClick={onClose} className="ui-icon-button" aria-label="Закрыть" title="Закрыть"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div></DialogActionContext.Provider>, document.body,
  );
}
