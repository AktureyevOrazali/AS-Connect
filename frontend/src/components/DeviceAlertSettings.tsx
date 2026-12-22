import { useEffect, useId, useRef, useState } from 'react';
import { AnchoredPopup } from './AnchoredPopup';
import { ToggleSquash } from './ToggleSquash';
import { useDeviceAlerts } from '../store/deviceAlerts';
import { canShowDesktopAlerts, unlockAlertAudio } from '../utils/deviceAlerts';

export function DeviceAlertSettings() {
  const { sound, desktop, setSound, setDesktop } = useDeviceAlerts();
  const desktopSupported = canShowDesktopAlerts();
  const [permission, setPermission] = useState(() => desktopSupported ? Notification.permission : 'default');
  const [status, setStatus] = useState('');
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!desktopSupported) return;
    const update = () => setPermission(Notification.permission);
    window.addEventListener('focus', update);
    return () => window.removeEventListener('focus', update);
  }, [desktopSupported]);

  const toggleSound = async () => {
    setStatus('');
    if (sound) { setSound(false); return; }
    if (await unlockAlertAudio()) setSound(true);
    else setStatus('Браузер не разрешил воспроизвести звук.');
  };

  const toggleDesktop = async () => {
    if (desktop && permission === 'granted') { setDesktop(false); setStatus(''); return; }
    try {
      const next = await Notification.requestPermission();
      setPermission(next);
      if (next === 'granted') {
        setDesktop(true);
        setStatus('Системные уведомления включены.');
      } else {
        setStatus('Разрешите уведомления в настройках сайта в браузере.');
      }
    } catch {
      setStatus('Системные уведомления недоступны в этом браузере.');
    }
  };

  return <>
    <button ref={trigger} type="button" className="btn btn-light" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(value => !value)}>Настройки уведомлений</button>
    {open && <AnchoredPopup anchor={trigger} onDismiss={() => setOpen(false)} id={id} role="group" className="notification-preferences" aria-label="Настройки уведомлений">
      <label><span>Звук в браузере</span><ToggleSquash checked={sound} onChange={() => void toggleSound()} /></label>
      <label><span>Системные уведомления</span><ToggleSquash checked={desktop && permission === 'granted'} disabled={!desktopSupported} onChange={() => void toggleDesktop()} /></label>
      {!desktopSupported && <p>Для системных уведомлений откройте защищённый адрес портала в поддерживаемом браузере.</p>}
      {desktopSupported && permission === 'denied' && <p>Уведомления заблокированы браузером. Разрешите их в настройках сайта.</p>}
      {status && <p role="status">{status}</p>}
    </AnchoredPopup>}
  </>;
}
