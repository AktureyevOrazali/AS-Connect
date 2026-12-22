export interface PortalPage {
  path: string;
  label: string;
  description: string;
  permission?: string;
  anyOf?: string[];
}

export interface PortalSection {
  id: string;
  label: string;
  description: string;
  pages: PortalPage[];
}

export const timesheetViews = [
  { key: 'daily', label: 'Дни и итоги' },
  { key: 'detail', label: 'Детальный список' },
  { key: 'breaks', label: 'Посещаемость' },
  { key: 'live', label: 'События СКУД' },
] as const;

export function canSeeVacationBalances(role?: string) {
  return role === 'DIRECTOR' || role === 'HR';
}

export const calendarPath = '/my-calendar';
export const tripsCalendarPath = `${calendarPath}?calendar=trips`;
export const vacationsCalendarPath = `${calendarPath}?calendar=vacations`;

// Shared by the sidebar and section navigation. Existing URLs remain deep links.
export const portalSections: PortalSection[] = [
  { id: 'workspace', label: 'Моя работа', description: 'Обзор, текущие задачи и уведомления.', pages: [
    { path: '/', label: 'Обзор', description: 'Главная страница, показатели и быстрые переходы.' },
    { path: '/tasks', label: 'Мои задачи', description: 'Личные задачи, поручения и сроки.' },
    { path: '/attention', label: 'Мои действия', description: 'Ваши незавершённые задачи, документы на подпись, возвраты, проверки табеля и авансовые отчёты.' },
    { path: '/notifications', label: 'Уведомления', description: 'Изменения по вашим задачам и документам, отметка прочитанных уведомлений.' },
    { path: '/profile', label: 'Профиль', description: 'Личные и рабочие данные текущего сотрудника.' },
  ] },
  { id: 'calendar', label: 'Календарь', description: 'Личное расписание и рабочие графики.', pages: [
    { path: calendarPath, label: 'Календарь', description: 'Личные события, повестка, рабочий график и отсутствия.' },
  ] },
  { id: 'documents', label: 'Документы', description: 'Создание, согласование и подписание служебных документов.', pages: [
    { path: '/service-docs', label: 'Все документы', description: 'Документы, доступные вашей роли: собственные, назначенные вам и доступные по полномочиям.' },
    { path: '/approval-routes', label: 'Маршруты согласования', description: 'Настройка автоматической цепочки подписантов по типу документа, подразделению и сумме. Нужна ответственным за согласование.' },
    { path: '/approval-metrics', label: 'Сроки согласования', description: 'Просрочки этапов, нагрузка согласующих и длительность согласования.' },
  ] },
  { id: 'employees', label: 'Сотрудники', description: 'Люди и структура компании.', pages: [
    { path: '/people', label: 'Сотрудники и профили', description: 'Физические лица, данные сотрудников, доступ в портал и рабочее досье.' },
    { path: '/honor-board', label: 'Доска почёта', description: 'Топ‑10 сотрудников месяца, достижения и назначения руководителей.' },
    { path: '/departments', label: 'Подразделения', description: 'Подразделения компании, их организации и руководители.' },
    { path: '/organizations', label: 'Организации', description: 'Юридические лица компании и их реквизиты.' },
  ] },
  { id: 'time', label: 'Рабочее время', description: 'Табель, события проходов, проверка отклонений и графики.', pages: [
    { path: '/timesheet', label: 'Табель', description: 'Учёт часов по дням, сводки, проходы СКУД, закрытие месяца и выгрузка.' },
    { path: '/attendance-review', label: 'Проверка отклонений', description: 'Разбор опозданий, ранних уходов и неполных проходов, подтверждение учтённых часов.' },
    { path: '/reports', label: 'Отчёт о посещаемости', description: 'Опоздания, ранние уходы и полнота проходов по подразделениям.' },
    { path: '/work-schedules', label: 'Графики сотрудников', description: 'Индивидуальные рабочие дни, начало и конец смены, обед и норма часов.' },
    { path: '/timesheet-settings', label: 'Настройки табеля', description: 'Общие правила рабочего времени, выходные и праздничные дни.' },
  ] },
  { id: 'finance', label: 'Финансы', description: 'Заявки на аванс, фактические операции и отчёты с чеками.', pages: [
    { path: '/finance', label: 'Финансовый обзор', description: 'Выдачи, подтверждённые расходы, возвраты и просроченные остатки.', anyOf: ['finance:read', 'finance:manage'] },
    { path: '/advance-ledger', label: 'Учёт и авансовые отчёты', description: 'Выдача, расходы, возвраты и остатки; отчёты с чеками и решения бухгалтерии.', anyOf: ['finance:read', 'finance:manage'] },
    { path: '/spending', label: 'Аналитика расходов', description: 'Заявки, расходы по авансам, регионы и подразделения.' },
    { path: '/my-advance-reports', label: 'Мои авансовые отчёты', description: 'Ваши авансы, расходы и чеки.' },
  ] },
  { id: 'communication', label: 'Коммуникации', description: 'Общение внутри компании и результаты собраний.', pages: [
    { path: '/community', label: 'Новости и чаты', description: 'Комьюнити, переписка, вложения и звонки.' },
    { path: '/meetings', label: 'Протоколы собраний', description: 'Протоколы, участники и принятые решения по собраниям.' },
  ] },
  { id: 'system', label: 'Администрирование', description: 'Доступ пользователей, подключения и справка о портале.', pages: [
    { path: '/users', label: 'Пользователи и доступ', description: 'Учётные записи, роли и права доступа.' },
    { path: '/audit', label: 'Журнал действий', description: 'История действий пользователей и изменений данных с фильтрами и выгрузкой.' },
    { path: '/integrations', label: 'Интеграции', description: 'Подключения внешних систем и параметры синхронизации, включая СКУД.' },
    { path: '/catalog', label: 'Номенклатура', description: 'Справочник позиций с кодами, группами и лимитами для работы с документами.' },
    { path: '/about', label: 'О программе', description: 'Назначение портала, роли пользователей и справочная информация.' },
  ] },
];

const permissionByPath: Record<string, string | string[]> = {
  '/spending': 'reports:read',
  '/': ['dashboard:personal', 'dashboard:area', 'dashboard:functional', 'dashboard:company'],
  '/attention': ['documents:self', 'documents:department', 'documents:company'],
  '/notifications': 'notifications:read', '/service-docs': ['documents:self', 'documents:department', 'documents:company'],
  '/letters': ['documents:self', 'documents:department', 'documents:company'], '/advances': ['documents:self', 'documents:department', 'documents:company', 'finance:read'],
  '/leaves': ['documents:self', 'documents:department', 'documents:company'], '/trips': ['documents:self', 'documents:department', 'documents:company'],
  '/trip-calendar': ['documents:self', 'documents:department', 'documents:company'],
  '/approval-routes': 'documents:approve', '/people': 'people:read', '/hr': ['documents:self', 'documents:department', 'documents:company'], '/vacations': ['people:manage', 'documents:department', 'dashboard:company', 'dashboard:area'],
  '/documents/new': ['documents:self', 'documents:department', 'documents:company'],
  '/my-advance-reports': ['documents:self', 'documents:department', 'documents:company'],
  '/timesheet': 'timesheet:read', '/attendance-review': 'attendance:review', '/work-schedules': 'timesheet:manage', '/timesheet-settings': 'timesheet:manage',
  '/finance': ['finance:read', 'finance:manage'], '/advance-ledger': ['finance:read', 'finance:manage', 'documents:self', 'documents:department', 'documents:company'], '/reports': 'reports:read', '/approval-metrics': 'reports:read',
  '/community': 'news:read', '/meetings': 'meetings:manage', '/organizations': 'directories:manage', '/departments': 'directories:manage', '/catalog': 'directories:manage',
  '/audit': 'audit:read', '/integrations': 'integrations:manage',
  '/users': 'users:manage',
};

export function canAccessPath(pathname: string, permissions: readonly string[] = []): boolean {
  const path = pathname === '/' ? '/' : pathname.replace(/\/$/, '');
  if (path === '/' || path === '/about') return true;
  const required = permissionByPath[path];
  if (!required) return true;
  return (Array.isArray(required) ? required : [required]).some(permission => permissions.includes(permission));
}

export function visiblePages(section: PortalSection, permissions: readonly string[] = []): PortalPage[] {
  return section.pages.filter(page => page.permission ? permissions.includes(page.permission) : page.anyOf ? page.anyOf.some(permission => permissions.includes(permission)) : canAccessPath(page.path, permissions));
}

export function sectionForPath(pathname: string) {
  const path = pathname === '/' ? '/' : pathname.replace(/\/$/, '');
  if (['/hr', '/letters', '/advances', '/leaves', '/trips', '/documents/new'].includes(path)) return portalSections.find(section => section.id === 'documents');
  if (path === '/change-password') return portalSections.find(section => section.id === 'workspace');
  if (path === '/trip-calendar' || path === '/vacations') return portalSections.find(section => section.id === 'calendar');
  return portalSections.find(section => section.pages.some(page => page.path === path));
}

const pageViews: Record<string, { query: string; label: string; description?: string; accessPath?: string }[]> = {
  [calendarPath]: [
    { query: 'view=month', label: 'Календарь на месяц', description: 'Рабочий график, личные события и отсутствия.' },
    { query: 'view=agenda', label: 'Повестка недели', description: 'Список личных событий.' },
    { query: 'calendar=trips', label: 'График командировок', description: 'Календарь поездок по подразделениям и статусам.', accessPath: '/trip-calendar' },
    { query: 'calendar=vacations', label: 'График отпусков', description: 'Календарь планируемых и фактических отпусков.', accessPath: '/vacations' },
  ],
  '/service-docs': [
    { query: 'scope=mine', label: 'Мои документы' },
    { query: 'scope=queue', label: 'Документы требуют действий', description: 'Документы на подпись и согласование.' },
    { query: 'scope=drafts', label: 'Черновики и возвраты' },
    { query: 'type=LETTER', label: 'Служебные письма' },
    { query: 'type=LEAVE', label: 'Заявления', description: 'Отпуск, больничный и другие заявления.' },
    { query: 'type=TRIP', label: 'Командировочные документы', description: 'Реестр заявок на командировки.' },
    { query: 'type=ADVANCE', label: 'Заявки на аванс' },
    { query: 'type=HR_CHANGE', label: 'Кадровые документы', description: 'Кадровые приказы, приём, перевод и увольнение.' },
  ],
  '/timesheet': timesheetViews.map(view => ({ query: `view=${view.key}`, label: `Табель · ${view.label}` })),
};

function normalizeSearch(text: string) {
  return text.toLocaleLowerCase('ru').replaceAll('ё', 'е').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

export function findNavigationPages(query: string, permissions: readonly string[], role?: string) {
  const terms = normalizeSearch(query);
  if (!terms.length) return [];

  return portalSections.flatMap(section => visiblePages(section, permissions).flatMap(page => {
    const views = (pageViews[page.path] ?? []).filter(view => !view.accessPath || canAccessPath(view.accessPath, permissions));
    if (page.path === calendarPath && canAccessPath('/vacations', permissions) && canSeeVacationBalances(role)) {
      views.push({ query: 'calendar=vacations&view=balances', label: 'Остатки отпусков' });
    }
    return [page, ...views.map(view => ({ ...view, path: `${page.path}?${view.query}` }))].flatMap(destination => {
      const label = normalizeSearch(destination.label);
      const context = normalizeSearch(`${section.label} ${destination.description ?? ''}`);
      const scores = terms.map(term => label.includes(term) ? 4 : label.some(word => word.startsWith(term)) ? 3 : context.some(word => word.startsWith(term)) ? 1 : 0);
      if (scores.includes(0)) return [];
      const score = scores.reduce<number>((sum, value) => sum + value, 0);
      return [{ path: destination.path, label: destination.label, section: section.label, score }];
    });
  })).sort((a, b) => b.score - a.score);
}
