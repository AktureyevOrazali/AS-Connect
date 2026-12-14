import { api } from './axios';
import { queryClient } from '../queryClient';
import { useAuthStore } from '../store/auth';
export interface CommunityCall {
  id: string; channelId: string; callerId: string; recipientId: string;
  mode: 'audio' | 'video'; status: 'ringing' | 'active' | 'ended'; createdAt: number;
}
export interface CallSignal { seq: number; kind: 'offer' | 'answer' | 'ice'; payload: string }
export const communityCallsApi = {
  current: () => queryClient.fetchQuery({ queryKey: ['current-call', useAuthStore.getState().user?.id], queryFn: () => api.get<CommunityCall | null>('/community/calls/current').then(result => result.data), staleTime: 500, retry: false }),
  start: (channelId: string, mode: 'audio' | 'video') => api.post<CommunityCall>(`/community/channels/${channelId}/calls`, { mode }).then(result => result.data),
  poll: (id: string, after: number, signal: AbortSignal) => api.get<CommunityCall & { signals: CallSignal[] }>(`/community/calls/${id}`, { params: { after }, signal, timeout: 5000 }).then(result => result.data),
  accept: (id: string) => api.post(`/community/calls/${id}/accept`),
  end: (id: string) => api.post(`/community/calls/${id}/end`),
  signal: (id: string, kind: CallSignal['kind'], payload: unknown) => api.post(`/community/calls/${id}/signals`, { kind, payload: JSON.stringify(payload) }),
  config: () => api.get<RTCConfiguration>('/community/calls/config').then(result => result.data),
};
