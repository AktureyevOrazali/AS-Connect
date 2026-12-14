import { useQuery } from '@tanstack/react-query';
import { peopleApi } from '../api/people';
import { useAuthStore } from '../store/auth';

export const roleNames: Record<string, string> = {
  ADMIN: 'Администратор', DIRECTOR: 'Генеральный директор', DEPUTY: 'Заместитель директора',
  BRANCH_DIRECTOR: 'Руководитель подразделения', MANAGER: 'Руководитель отдела', ACCOUNTING: 'Бухгалтер',
  HR: 'Кадровик', NONE: 'Сотрудник',
};

export function useSelfProfile() {
  const user = useAuthStore(state => state.user);
  const person = useQuery({
    queryKey: ['self-profile', user?.id, user?.personId],
    queryFn: () => peopleApi.getById(user!.personId!),
    enabled: !!user?.personId,
  });
  return { user, person, role: roleNames[user?.role || ''] || 'Сотрудник' };
}

export function initials(name = '') {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'AS';
}
