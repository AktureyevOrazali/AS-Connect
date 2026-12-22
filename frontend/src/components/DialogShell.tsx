import { useId, useRef, type CSSProperties, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { X } from '../icons';
import { DialogActionContext } from './DialogActionContext';
import { useStageFocus } from '../hooks/useStageFocus';
import { useSurfaceExit } from '../hooks/useSurfaceExit';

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
  const layer = useRef<HTMLDivElement>(null);
  const layerRef = useSurfaceExit(layer, 'dialog');
  const dialog = useRef<HTMLDivElement>(null);
  const pressedBackdrop = useRef(false);
  useStageFocus(isOpen, layer, dialog, onClose, () => document.getElementById('portal-content'));
  if (!isOpen) return null;
  return createPortal(
    <DialogActionContext.Provider value={true}><div ref={layerRef} className="ui-dialog-overlay stage-focus"
      onPointerDown={event => { pressedBackdrop.current = event.target === event.currentTarget; }}
      onClick={event => {
        if (pressedBackdrop.current && event.target === event.currentTarget) onClose();
        pressedBackdrop.current = false;
      }}>
      <div ref={(node) => { dialog.current = node; if (typeof contentRef === 'function') contentRef(node); else if (contentRef) contentRef.current = node; }} role="dialog" aria-labelledby={titleId} tabIndex={-1} className={`ui-dialog ${className}`} style={style}>
        <div className="ui-dialog-head">
          <div id={titleId} className="ui-dialog-title">{typeof title === 'string' ? <h3>{title}</h3> : title}</div>
          <button type="button" onClick={onClose} className="ui-icon-button" aria-label="Закрыть" title="Закрыть"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div></DialogActionContext.Provider>, document.body,
  );
}
