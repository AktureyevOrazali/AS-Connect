import { useRef, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';

// Bencho Slide to confirm pattern. The action fires only on release at the end.
// A separate button keeps confirmation usable with keyboard and assistive input.
export function SlideToConfirm({ onConfirm }: { onConfirm: () => void }) {
  const [progress, setProgress] = useState(0);
  const fired = useRef(false);
  const finish = () => { if (!fired.current) { fired.current = true; onConfirm(); } };
  return <div className="bencho-confirm">
    <label className="bencho-confirm-track"><span aria-hidden="true">{progress >= 95 ? <Check size={16} /> : <ArrowRight size={16} />} Сдвиньте для подтверждения</span>
      <input type="range" min={0} max={100} value={progress} aria-label="Сдвиньте до конца и отпустите для подтверждения" onChange={event => setProgress(Number(event.target.value))} onPointerUp={event => { if (Number(event.currentTarget.value) >= 95) finish(); else setProgress(0); }} onPointerCancel={() => setProgress(0)} onKeyUp={event => { if (['ArrowRight', 'ArrowUp', 'End'].includes(event.key) && progress >= 95) finish(); }} />
    </label>
    <button type="button" className="btn btn-primary" onClick={finish}>Подтвердить</button>
  </div>;
}
