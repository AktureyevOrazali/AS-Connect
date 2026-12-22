import { useRef, useState, type CSSProperties } from 'react';
import { ArrowRight, Check } from '../../icons';

// Bencho Slide to confirm pattern. The action fires only on release at the end.
// A separate button keeps confirmation usable with keyboard and assistive input.
export function SlideToConfirm({ onConfirm }: { onConfirm: () => void }) {
  const [progress, setProgress] = useState(0);
  const [returning, setReturning] = useState(false);
  const fired = useRef(false);
  const finish = () => { if (!fired.current) { fired.current = true; onConfirm(); } };
  const reset = () => {
    setReturning(true);
    setProgress(0);
  };
  return <div className="bencho-confirm">
    <label className="bencho-confirm-track" data-returning={returning || undefined}
      style={{ '--confirm-progress': progress / 100 } as CSSProperties}>
      <span className="bencho-confirm-fill" aria-hidden="true" />
      <span className="bencho-confirm-label" aria-hidden="true">Сдвиньте для подтверждения</span>
      <span className="bencho-confirm-thumb" aria-hidden="true"><span>{progress >= 95 ? <Check size={16} /> : <ArrowRight size={16} />}</span></span>
      <input type="range" min={0} max={100} value={progress} dir="ltr" aria-label="Сдвиньте до конца и отпустите для подтверждения"
        onPointerDown={() => setReturning(false)}
        onChange={event => { setReturning(false); setProgress(Number(event.target.value)); }}
        onPointerUp={event => { if (Number(event.currentTarget.value) >= 95) finish(); else reset(); }}
        onPointerCancel={reset} onBlur={reset}
        onKeyUp={event => {
          if (['ArrowRight', 'ArrowUp', 'End'].includes(event.key) && Number(event.currentTarget.value) >= 95) finish();
        }} />
    </label>
    <button type="button" className="btn btn-primary" onClick={finish}>Подтвердить</button>
  </div>;
}
