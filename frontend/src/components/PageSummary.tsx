import { RollingCounter } from './bencho/RollingCounter';
import type { ReactNode } from 'react';
import type { LucideIcon } from '../icons';

export function PageSummary({ items, label = 'Сводка' }: {
  items: { label: string; value: ReactNode; icon?: LucideIcon; hint?: string; tone?: 'warning' }[];
  label?: string;
}) {
  return <dl className="page-summary" aria-label={label}>
    {items.map(item => <div className="page-summary-item" data-tone={item.tone} key={item.label}>
      <dt><span>{item.label}</span>{item.icon && <item.icon className="summary-icon" size={18} strokeWidth={1.8} aria-hidden="true" />}</dt>
      <dd><strong>{typeof item.value === 'number' && Number.isFinite(item.value) ? <RollingCounter value={item.value} /> : item.value}</strong>{item.hint && <small>{item.hint}</small>}</dd>
    </div>)}
  </dl>;
}
