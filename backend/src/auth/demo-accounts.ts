import type { UserRole } from '@prisma/client';

export const DEMO_ACCOUNTS: Record<string, { role: UserRole; name: string }> = {
  admin: { role: 'ADMIN', name: 'Администратор' },
  director: { role: 'DIRECTOR', name: 'Генеральный директор' },
  deputy: { role: 'DEPUTY', name: 'Заместитель директора' },
  branch: { role: 'BRANCH_DIRECTOR', name: 'Руководитель подразделения' },
  manager: { role: 'MANAGER', name: 'Руководитель отдела' },
  accounting: { role: 'ACCOUNTING', name: 'Бухгалтер' },
  hr: { role: 'HR', name: 'Кадровик' },
  employee: { role: 'NONE', name: 'Сотрудник' },
};
export const DEMO_DOMAIN = '@demo.azia.local';
export const isDemoAccount = (email?: string) =>
  !!email?.toLowerCase().endsWith(DEMO_DOMAIN);
