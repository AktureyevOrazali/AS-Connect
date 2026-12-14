import { create } from 'zustand';
import type { User } from '../types';
import { queryClient } from '../queryClient.ts';

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  setUser: (user: User | null) => void;
  setLoading: (loading: boolean) => void;
  login: (token: string, user: User) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  isLoading: true,
  setUser: (user) => set({ user, isAuthenticated: !!user }),
  setLoading: (isLoading) => set({ isLoading }),
  login: (token, user) => {
    queryClient.clear();
    localStorage.setItem('token', token);
    set({ user, isAuthenticated: true, isLoading: false });
  },
  logout: () => {
    queryClient.clear();
    localStorage.removeItem('token');
    set({ user: null, isAuthenticated: false, isLoading: false });
  },
}));
