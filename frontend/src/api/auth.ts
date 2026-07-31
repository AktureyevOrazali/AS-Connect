import { api } from './axios';
import type { LoginCredentials, AuthResponse, User } from '../types';

export const authApi = {
  login: (credentials: LoginCredentials) =>
    api.post<AuthResponse>('/auth/login', credentials).then((res) => res.data),

  register: (data: { email: string; password: string; name: string; role: string }) =>
    api.post<AuthResponse>('/auth/register', data).then((res) => res.data),

  me: () => api.get<User>('/auth/me').then((res) => res.data),
};
