import { SlideToConfirm } from './bencho/SlideToConfirm';
import { Check as ActionCheckIcon, X as ActionXIcon } from '../icons';
import { ActionButton } from './ActionButton';
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { DialogShell } from './DialogShell';
import { AlertCircle } from '../icons';
import { FeedbackContext, type ConfirmOptions } from './feedback';
export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<{ message: string; kind: 'confirm' | 'alert'; confirmLabel?: string } | null>(null);
  const resolve = useRef<((result: boolean) => void) | null>(null);
  const finish = useCallback((result: boolean) => { resolve.current?.(result); resolve.current = null; setRequest(null); }, []);
  const confirm = useCallback((message: string, options?: ConfirmOptions) => new Promise<boolean>((done) => { resolve.current?.(false); resolve.current = done; setRequest({ message, kind: 'confirm', confirmLabel: options?.confirmLabel }); }), []);
  const alert = useCallback((message: string) => { resolve.current?.(false); resolve.current = null; setRequest({ message, kind: 'alert' }); }, []);
  const value = useMemo(() => ({ confirm, alert }), [confirm, alert]);
  return <FeedbackContext.Provider value={value}>{children}<DialogShell isOpen={!!request} onClose={() => finish(false)} title={request?.kind === 'confirm' ? 'Подтверждение действия' : 'Уведомление'} className="ui-feedback-dialog"><div className="modal-body ui-feedback-message"><AlertCircle size={24} /><p>{request?.message}</p></div><div className="modal-foot">{request?.kind === 'confirm' && <ActionButton icon={<ActionXIcon size={18} />} type="button" className="btn btn-light" onClick={() => finish(false)}>Отмена</ActionButton>}{request?.kind === 'confirm' ? request.confirmLabel ? <ActionButton type="button" className="btn btn-danger" onClick={() => finish(true)}>{request.confirmLabel}</ActionButton> : <SlideToConfirm key={request.message} onConfirm={() => finish(true)} /> : <ActionButton icon={<ActionCheckIcon size={18} />} type="button" className="btn btn-primary" onClick={() => finish(true)}>Понятно</ActionButton>}</div></DialogShell></FeedbackContext.Provider>;
}
