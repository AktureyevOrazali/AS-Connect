import { api } from './axios';
import type { LoginCredentials, AuthResponse, User } from '../types';

export const authApi = {
  login: (credentials: LoginCredentials) =>
    api.post<AuthResponse>('/auth/login', credentials).then((res) => res.data),

  me: () => api.get<User>('/auth/me').then((res) => res.data),
  switchTestWorkflowRole: (role: User['role']) =>
    api.post<AuthResponse>('/auth/test-workflow-role', { role }).then(res => res.data),
  changePassword: (data: { currentPassword: string; newPassword: string }) =>
    api.post<AuthResponse>('/auth/change-password', data).then(res => res.data),

  registrationOptions: () => api.get<{ id: string; name: string; organization: { id: string; name: string } }[]>('/auth/registration-options').then(res => res.data),
  signup: (data: { email: string; password: string; name: string; departmentId: string; position?: string }) =>
    api.post<{ status: 'pending' }>('/auth/signup', data).then((res) => res.data),
};
