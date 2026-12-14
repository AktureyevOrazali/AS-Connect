import { useEffect, useState } from 'react';
import { useDeviceAlerts } from '../store/deviceAlerts';
import { canShowDesktopAlerts, unlockAlertAudio } from '../utils/deviceAlerts';

export function DeviceAlertSettings() {
  const { sound, desktop, setSound, setDesktop } = useDeviceAlerts();
  const desktopSupported = canShowDesktopAlerts();
  const [permission, setPermission] = useState(() => desktopSupported ? Notification.permission : 'default');
  const [status, setStatus] = useState('');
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

  return <details className="device-alert-settings">
    <summary className="btn btn-light">Настройки уведомлений</summary>
    <div className="device-alert-settings-menu">
      <div className="actions">
        <button type="button" className="btn btn-light" aria-pressed={sound} onClick={() => void toggleSound()}>Звук в браузере</button>
        <button type="button" className="btn btn-light" aria-pressed={desktop && permission === 'granted'}
          disabled={!desktopSupported} onClick={() => void toggleDesktop()}>Системные уведомления</button>
      </div>
      {!desktopSupported && <p>Для системных уведомлений откройте защищённый адрес портала в поддерживаемом браузере.</p>}
      {desktopSupported && permission === 'denied' && <p>Уведомления заблокированы браузером. Разрешите их в настройках сайта.</p>}
      {status && <p role="status">{status}</p>}
    </div>
  </details>;
}
