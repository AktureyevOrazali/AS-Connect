import { useCallback, useMemo, useState } from 'react';
import { ToastStack } from './ToastStack';
import type { NotificationItem } from '../../api/operations';

export function NotificationToasts({ items, onNavigate }: { items?: NotificationItem[]; onNavigate: (href: string) => void }) {
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set());
  const dismiss = useCallback((id: string) => setDismissed(previous => new Set([...previous, id])), []);
  const toasts = useMemo(() => (items || []).filter(item => !item.read && !dismissed.has(item.id)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3).map(item => ({ id: item.id, title: item.title, body: item.detail, href: item.href })), [items, dismissed]);
  return <ToastStack items={toasts} onDismiss={dismiss} onNavigate={onNavigate} />;
}
