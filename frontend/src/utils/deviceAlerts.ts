import { useDeviceAlerts } from '../store/deviceAlerts';

let audio: AudioContext | undefined;

export const canShowDesktopAlerts = () => window.isSecureContext && typeof window.Notification === 'function';

export async function unlockAlertAudio() {
  if (typeof window.AudioContext !== 'function') return false;
  try {
    audio ??= new AudioContext();
    if (audio.state !== 'running') await audio.resume();
    return audio.state === 'running';
  } catch {
    return false;
  }
}

export function playAlertTone(call = false) {
  if (audio?.state !== 'running') return;
  const context = audio;
  const notes = call ? [523.25, 659.25, 523.25] : [659.25, 880];
  notes.forEach((frequency, index) => {
    const start = context.currentTime + index * (call ? 0.2 : 0.1);
    const end = start + (call ? 0.17 : 0.13);
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(call ? 0.14 : 0.11, start + 0.02);
    volume.gain.linearRampToValueAtTime(0, end);
    tone.connect(volume);
    volume.connect(context.destination);
    tone.onended = () => { tone.disconnect(); volume.disconnect(); };
    tone.start(start);
    tone.stop(end);
  });
}

type Notice = { id: string; title: string; href: string; call?: boolean };
const deliveredHere = new Set<string>();

function claim(userId: string, id: string) {
  const key = `as-connect-alerted:${userId}`;
  const memoryId = `${key}:${id}`;
  if (deliveredHere.has(memoryId)) return false;
  try {
    const values: unknown = JSON.parse(localStorage.getItem(key) || '[]');
    const recent = Array.isArray(values) ? values.filter(value => typeof value === 'string') as string[] : [];
    if (recent.includes(id)) return false;
    localStorage.setItem(key, JSON.stringify([...recent.slice(-199), id]));
  } catch { /* The current tab can still deduplicate without storage. */ }
  if (deliveredHere.size >= 400) deliveredHere.clear();
  deliveredHere.add(memoryId);
  return true;
}

export function deliverAlert(userId: string, notice: Notice, navigate: (href: string) => void, isCurrent = () => true) {
  const deliver = () => {
    if (!isCurrent()) return null;
    const { sound, desktop } = useDeviceAlerts.getState();
    const canPlay = sound && audio?.state === 'running';
    const canShow = desktop && canShowDesktopAlerts() && Notification.permission === 'granted' &&
      (notice.call || document.visibilityState !== 'visible' || !document.hasFocus());
    if ((!canPlay && !canShow) || !claim(userId, notice.id)) return null;

    if (canPlay) playAlertTone(notice.call);
    let popup: Notification | undefined;
    if (canShow) {
      try {
        popup = new Notification(notice.title, {
          body: 'AS-Connect',
          tag: `as-connect-${userId}-${notice.id}`,
          icon: '/brand/as-connect-mark.svg',
          silent: canPlay,
        });
        popup.onclick = () => { window.focus(); navigate(notice.href); popup?.close(); };
      } catch { /* Some mobile browsers only support service worker notifications. */ }
    }
    return { canPlay, close: () => popup?.close() };
  };
  return navigator.locks
    ? navigator.locks.request(`as-connect-alerts:${userId}`, deliver).catch(deliver)
    : Promise.resolve(deliver());
}
