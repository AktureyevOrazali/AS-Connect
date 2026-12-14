import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const deviceAlertsKey = 'as-connect-device-alerts';

export const useDeviceAlerts = create<{
  sound: boolean;
  desktop: boolean;
  setSound: (sound: boolean) => void;
  setDesktop: (desktop: boolean) => void;
}>()(persist(set => ({
  sound: false,
  desktop: false,
  setSound: sound => set({ sound }),
  setDesktop: desktop => set({ desktop }),
}), { name: deviceAlertsKey }));
