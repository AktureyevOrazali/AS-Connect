import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { communityApi } from '../api/community';
import type { NotificationItem } from '../api/operations';
import { deviceAlertsKey, useDeviceAlerts } from '../store/deviceAlerts';
import { deliverAlert, unlockAlertAudio } from '../utils/deviceAlerts';

export function DeviceAlertEvents({ userId, items, navigate }: {
  userId: string;
  items?: NotificationItem[];
  navigate: (href: string) => void;
}) {
  const { sound, desktop } = useDeviceAlerts();
  const enabled = sound || desktop;
  const workflowSeen = useRef<Set<string> | null>(null);
  const chatBaseline = useRef<number | null>(null);
  const latestByChat = useRef(new Map<string, { id: string; time: number }>());
  const { data: channels } = useQuery({
    queryKey: ['community', userId, 'channels'],
    queryFn: communityApi.getChannels,
    enabled,
    refetchInterval: enabled ? 8000 : false,
    refetchIntervalInBackground: enabled,
  });

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === deviceAlertsKey) void useDeviceAlerts.persist.rehydrate();
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  useEffect(() => {
    if (!sound) return;
    const unlock = () => { void unlockAlertAudio(); };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [sound]);

  useEffect(() => {
    if (!items) return;
    const seen = workflowSeen.current;
    if (!seen) {
      workflowSeen.current = new Set(items.map(item => item.id));
      return;
    }
    const fresh = items.find(item => !item.read && !seen.has(item.id));
    for (const item of items) seen.add(item.id);
    if (enabled && fresh) void deliverAlert(userId, {
      id: `workflow:${fresh.id}`, title: 'Новое уведомление портала', href: fresh.href,
    }, navigate);
  }, [enabled, items, navigate, userId]);

  useEffect(() => {
    if (!enabled || !channels) return;
    const firstRead = chatBaseline.current;
    if (firstRead === null) chatBaseline.current = Date.now();
    const current = latestByChat.current;
    const newMessages = channels.flatMap(channel => {
      const message = channel.messages?.[0];
      if (channel.type !== 'CHAT' || !message?.id || !message.authorId) return [];
      const time = Date.parse(message.createdAt);
      if (!Number.isFinite(time)) return [];
      const previous = current.get(channel.id);
      if (previous && (previous.time > time || (previous.time === time && previous.id >= message.id))) return [];
      current.set(channel.id, { id: message.id, time });
      if (message.authorId === userId || firstRead === null || (!previous && time <= firstRead)) return [];
      return [{ channelId: channel.id, id: message.id, time }];
    });
    const message = newMessages.sort((a, b) => b.time - a.time)[0];
    if (message) void deliverAlert(userId, {
      id: `chat:${message.id}`, title: 'Новое сообщение', href: `/community?chat=${encodeURIComponent(message.channelId)}`,
    }, navigate);
  }, [channels, enabled, navigate, userId]);

  return null;
}
