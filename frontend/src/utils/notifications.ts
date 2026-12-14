import type { QueryClient } from '@tanstack/react-query';
import type { NotificationItem } from '../api/operations';

export async function markNotificationsRead(cache: QueryClient, userId: string, ids: string[], persist: (id: string) => Promise<unknown>) {
  const unique = [...new Set(ids)];
  const results = await Promise.allSettled(unique.map(persist));
  const saved = new Set(unique.filter((_, index) => results[index].status === 'fulfilled'));
  if (saved.size) {
    const queryKey = ['notifications', userId];
    await cache.cancelQueries({ queryKey, exact: true });
    cache.setQueryData<NotificationItem[]>(queryKey, items => items?.map(item => saved.has(item.id) ? { ...item, read: true } : item));
    await cache.invalidateQueries({ queryKey, exact: true });
  }
  const failed = results.find(result => result.status === 'rejected');
  if (failed?.status === 'rejected') throw failed.reason;
}
