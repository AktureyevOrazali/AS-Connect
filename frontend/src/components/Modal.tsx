import type { ReactNode } from 'react';
import { DialogShell } from './DialogShell';
interface ModalProps { isOpen: boolean; onClose: () => void; title: string; children: ReactNode; className?: string }
export function Modal({ isOpen, onClose, title, children, className }: ModalProps) {
  return <DialogShell isOpen={isOpen} onClose={onClose} title={title} className={`shared-modal ${className || 'max-w-lg'}`}><div className="shared-modal-body">{children}</div></DialogShell>;
}
