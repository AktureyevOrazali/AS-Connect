import { useCallback, useMemo, useState } from 'react';
import { ToastStack } from './ToastStack';
import { operationsApi, type NotificationItem } from '../../api/operations';
import { useQueryClient } from '@tanstack/react-query';
import { markNotificationsRead } from '../../utils/notifications';

export function NotificationToasts({ items, userId }: { items?: NotificationItem[]; userId?: string }) {
  const cache = useQueryClient();
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set());
  const dismiss = useCallback((id: string) => setDismissed(previous => new Set([...previous, id])), []);
  const toasts = useMemo(() => (items || []).filter(item => !item.read && !dismissed.has(item.id)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3).map(item => ({ id: item.id, title: item.title, body: item.detail, href: item.href })), [items, dismissed]);
  return <ToastStack items={toasts} onDismiss={dismiss} onOpen={id => {
    if (userId) void markNotificationsRead(cache, userId, [id], operationsApi.readNotification).catch(() => undefined);
  }} />;
}
