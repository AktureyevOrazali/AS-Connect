import { useState } from 'react';
import { RollingCounter } from './RollingCounter';

// Adapted from Bencho Context meter, MIT. See THIRD_PARTY_NOTICES.md.
/* Each kind keeps its proportional share. Hovering or focusing its
   legend row highlights that share without reshuffling the chart.
   The portal uses a donut and aligned legend instead of a tiny dot field. */
export function ContextMeter({ items }: { items: { label: string; value: number }[] }) {
  const [hot, setHot] = useState<number | null>(null);
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const share = (value: number) => total ? value / total : 0;
  return <div className="bencho-context bencho-context-donut" onPointerLeave={() => setHot(null)}>
    <div className="bencho-context-chart">
      <svg viewBox="0 0 132 132" role="img" aria-label={`Задач всего: ${total}. ${items.map(item => `${item.label}: ${item.value}`).join('. ')}`}>
        <circle className="bencho-context-track" cx="66" cy="66" r="52" fill="none" strokeWidth="14" />
        {items.map((item, index) => {
          const offset = items.slice(0, index).reduce((sum, previous) => sum + previous.value, 0);
          const length = share(item.value) * 100;
          const gap = item.value < total ? Math.min(1, length / 3) : 0;
          return <circle key={item.label} className="bencho-context-arc" data-kind={index} data-dim={hot !== null && hot !== index || undefined} cx="66" cy="66" r="52" pathLength="100" fill="none" strokeWidth="14" strokeDasharray={`${length - gap} 100`} strokeDashoffset={-share(offset) * 100} transform="rotate(-90 66 66)" />;
        })}
      </svg>
      <div className="bencho-context-center" aria-hidden="true"><strong><RollingCounter value={hot === null ? total : items[hot].value} /></strong><small>{hot === null ? 'Всего' : items[hot].label}</small></div>
    </div>
    <div className="bencho-context-breakdown" role="group" aria-label="Распределение задач по статусам">{items.map((item, index) => <button type="button" key={item.label} data-highlight={hot === index || undefined} onPointerEnter={() => setHot(index)} onFocus={() => setHot(index)} onBlur={() => setHot(null)}><i data-kind={index} /><span>{item.label}</span><b>{item.value}</b><small>{(share(item.value) * 100).toLocaleString('ru-RU', { maximumFractionDigits: 1 })}%</small></button>)}</div>
  </div>;
}
