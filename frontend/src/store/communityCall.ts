import { create } from 'zustand';

type CallRequest = { channelId: string; mode: 'audio' | 'video'; nonce: number };
export const useCommunityCallStore = create<{
  request: CallRequest | null;
  start: (channelId: string, mode: 'audio' | 'video') => void;
  clear: () => void;
}>(set => ({
  request: null,
  start: (channelId, mode) => set({ request: { channelId, mode, nonce: Date.now() } }),
  clear: () => set({ request: null }),
}));
