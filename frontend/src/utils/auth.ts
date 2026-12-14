import { isAxiosError } from 'axios';
import { Banknote, Briefcase, Landmark, Layers, Settings, User, UserCheck, Users } from '../icons';
import type { UserRole } from '../types';

export const authRoles: { value: UserRole; label: string; email: string; icon: typeof User }[] = [
  { value: 'ADMIN', label: 'Администратор', email: 'admin@azia.local', icon: Settings },
  { value: 'NONE', label: 'Сотрудник', email: 'employee@azia.local', icon: User },
  { value: 'HR', label: 'Кадровик', email: 'hr@azia.local', icon: UserCheck },
  { value: 'ACCOUNTING', label: 'Бухгалтер', email: 'accounting@azia.local', icon: Banknote },
  { value: 'MANAGER', label: 'Руководитель отдела', email: 'manager@azia.local', icon: Users },
  { value: 'BRANCH_DIRECTOR', label: 'Руководитель подразделения', email: 'branch@azia.local', icon: Landmark },
  { value: 'DEPUTY', label: 'Заместитель директора', email: 'deputy@azia.local', icon: Layers },
  { value: 'DIRECTOR', label: 'Генеральный директор', email: 'director@azia.local', icon: Briefcase },
];

export function authError(error: unknown, fallback: string) {
  if (!isAxiosError(error)) return fallback;
  const message: unknown = error.response?.data?.message;
  const translations: Record<string, string> = {
    'Invalid credentials': 'Неверный email или пароль.',
    'User not found': 'Аккаунт с таким email не найден.',
    'Account is disabled': 'Аккаунт ещё не активирован. Обратитесь к администратору.',
    'Email already registered': 'Этот email уже зарегистрирован.',
  };
  if (typeof message === 'string') return translations[message] || message;
  return fallback;
}
