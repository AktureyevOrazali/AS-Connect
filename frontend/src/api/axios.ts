import axios from 'axios';
import { useAuthStore } from '../store/auth';
import { invalidateReferenceData } from './referenceData';
import { queryClient } from '../queryClient';

const attendanceQueries = new Set(['timesheet-attendance', 'attendance-analytics', 'employee-attendance', 'employee-records', 'dashboard-attendance', 'review-days']);

export const api = axios.create({
  baseURL: '/api',
  timeout: 30_000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    if (!['get', 'head', 'options'].includes(response.config.method || 'get') && !response.config.url?.endsWith('/preflight')) {
      const path = response.config.url || '';
      if (path.startsWith('/global-tasks/board/')) return response;
      if (path.startsWith('/people/enbek/') && path !== '/people/enbek/import') return response;
      const imports = /^\/(hikcentral\/sync-attendance(?:-db)?|integrations\/[^/]+\/scan-csv(?:-now)?)(\/|$)/.test(path);
      if (imports || /^\/(people|departments|organizations)(\/|$)/.test(path)) invalidateReferenceData();
      if (imports || /^\/(global-tasks|documents|timesheet|vacations)(\/|$)/.test(path) || /^\/operations\/(advances|expenses|reviews|schedules|closures)(\/|$)/.test(path)) {
        void queryClient.invalidateQueries({ queryKey: ['attention'] });
      }
      if (/^\/(people|departments|organizations|global-tasks|documents|vacations)(\/|$)/.test(path) || /^\/operations\/(advances|expenses)(\/|$)/.test(path)) {
        void queryClient.invalidateQueries({ queryKey: ['work-overview'] });
      }
      if (imports || /^\/(timesheet|vacations|documents|people|departments)(\/|$)/.test(path) || /^\/operations\/(schedules|reviews|closures)(\/|$)/.test(path)) {
        void queryClient.invalidateQueries({ predicate: query => attendanceQueries.has(String(query.queryKey[0])) });
      }
    }
    return response;
  },
  (error) => {
    if (error.response?.status === 401 && !['/auth/login', '/auth/signup'].includes(error.config?.url)) {
      // Ignore responses from requests made with a previous session token.
      const authorization = error.config?.headers?.Authorization;
      if (authorization === `Bearer ${localStorage.getItem('token')}`) {
        useAuthStore.getState().logout();
      }
    }
    return Promise.reject(error);
  }
);
