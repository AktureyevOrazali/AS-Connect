import { SearchExpand } from "./SearchExpand";
import { NotificationToasts } from './bencho/NotificationToasts';
import { DeviceAlertEvents } from './DeviceAlertEvents';
import { useDeviceAlerts } from '../store/deviceAlerts';
import { EmployeeWelcome } from './EmployeeWelcome';
import { PortalTour, type PortalTourStep } from './PortalTour';
import { useFeedback } from './feedback';
import { TableExpandControls } from './TableExpandControls';
import { useQuery } from '@tanstack/react-query';
import { operationsApi } from '../api/operations';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/auth';
import { authApi } from '../api/auth';
import type { ReactNode } from 'react';
import {
  LogOut,
  ClipboardList,
  LayoutDashboard,
  FileText,
  Clock,
  Settings,
  CalendarDays,
  CircleHelp,
  Contact,
  Briefcase,
  Sun,
  Moon,
  MessageCircle,
  Grid2X2,
  Bell,
  BellRing,
  ChevronDown,
  ChevronLeft,
  X,
  type LucideIcon,
} from '../icons';
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Brand } from './Brand';
import { demoMode, trainingMode } from '../config';
import { calendarPath, findNavigationPages, portalSections, sectionForPath, visiblePages } from '../router/sections';
import { preloadPage } from '../router/pages';
import { SectionNavigation } from './SectionNavigation';
import './PortalTopbar.css';
import { useThemeStore } from '../store/theme';

const GlobalCommunityCalls = lazy(() => import('./CommunityCalls').then(module => ({ default: module.GlobalCommunityCalls })));

interface LayoutProps {
  children: ReactNode;
}

const sectionIcons: Record<string, LucideIcon> = {
  workspace: LayoutDashboard, documents: FileText, employees: Contact,
  calendar: CalendarDays, time: Clock, finance: Briefcase,
  communication: MessageCircle, system: Settings,
};

const navGroups = [
  { title: 'Работа', sections: ['workspace', 'calendar', 'documents', 'communication'] },
  { title: 'Компания', sections: ['employees', 'time', 'finance', 'system'] },
];

const mobileDestinations = [
  { path: '/', label: 'Главная', icon: LayoutDashboard },
  { path: '/tasks', label: 'Задачи', icon: ClipboardList },
  { path: calendarPath, label: 'Календарь', icon: CalendarDays },
  { path: '/service-docs', label: 'Документы', icon: FileText },
];

const sectionPreferenceKey = 'as-connect-nav-sections';

function readSectionPreferences(): Record<string, boolean> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(sectionPreferenceKey) || '{}');
    return saved && typeof saved === 'object' ? Object.fromEntries(Object.entries(saved).filter(([, expanded]) => typeof expanded === 'boolean')) : {};
  } catch {
    return {};
  }
}

const roleOptions = [
  { value: 'ADMIN', label: 'Администратор', email: 'admin@azia.local' },
  { value: 'DIRECTOR', label: 'Генеральный директор', email: 'director@azia.local' },
  { value: 'DEPUTY', label: 'Заместитель директора', email: 'deputy@azia.local' },
  { value: 'BRANCH_DIRECTOR', label: 'Руководитель подразделения', email: 'branch@azia.local' },
  { value: 'MANAGER', label: 'Руководитель отдела', email: 'manager@azia.local' },
  { value: 'ACCOUNTING', label: 'Бухгалтер', email: 'accounting@azia.local' },
  { value: 'HR', label: 'Кадровик', email: 'hr@azia.local' },
  { value: 'NONE', label: 'Сотрудник', email: 'employee@azia.local' },
] as const;

function RoleSwitcher() {
  const { alert } = useFeedback();
  const { user, login } = useAuthStore();
  const [isLoading, setIsLoading] = useState(false);

  const handleChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const email = e.target.value;
    const selected = roleOptions.find(role => role.email === email);
    if (!selected || email === user?.email || (user?.testWorkflow && selected.value === user.role)) return;

    setIsLoading(true);
    try {
      const response = user?.testWorkflow
        ? await authApi.switchTestWorkflowRole(selected.value)
        : await authApi.login({ email, password: 'demo123', demo: true });
      login(response.access_token, response.user);
      window.location.reload();
    } catch (err: any) {
      console.error('Role switch failed', err);
      alert(err.response?.data?.message || 'Не удалось сменить роль');
    } finally {
      setIsLoading(false);
    }
  };

  const options = user?.testWorkflow
    ? roleOptions.filter(role => ['NONE', 'MANAGER', 'HR', 'ACCOUNTING', 'BRANCH_DIRECTOR'].includes(role.value))
    : roleOptions;
  const currentEmail = options.find((role) => user?.isDemo || user?.testWorkflow ? role.value === user.role : role.email === user?.email)?.email || '';

  return (
    <div className="role-switcher">
      <label htmlFor="role-switcher">{isLoading ? 'Смена роли...' : 'Текущая роль'}</label>
      <select id="role-switcher" value={currentEmail} onChange={handleChange} disabled={isLoading}>
        {!currentEmail && <option value="">{roleOptions.find((role) => role.value === user?.role)?.label || 'Текущий пользователь'}</option>}
        {options.map((role) => (
          <option key={role.email} value={role.email}>
            {role.label}
          </option>
        ))}
      </select>
      <span>{user?.isDemo ? 'Демо-профиль без привязки к сотруднику' : user?.email || ''}</span>
    </div>
  );
}

function getInitials(name?: string) {
  if (!name) return '—';
  return name
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export function Layout({ children }: LayoutProps) {
  const { user, logout } = useAuthStore();
  const permissions = user?.permissions || [];
  const alertsEnabled = useDeviceAlerts(state => state.sound || state.desktop);
  const notifications = useQuery({ queryKey: ['notifications', user?.id], queryFn: operationsApi.notifications, enabled: !!user, refetchInterval: 15000, refetchIntervalInBackground: alertsEnabled });
  const { theme, toggleTheme } = useThemeStore();
  const navigate = useNavigate();
  const location = useLocation();
  const activeSection = sectionForPath(location.pathname);
  const unreadCount = notifications.data?.filter(item => !item.read).length || 0;
  const NotificationIcon = unreadCount > 0 ? BellRing : Bell;
  const [mobileOpen, setMobileOpen] = useState(false);
  const [navSearch, setNavSearch] = useState('');
  const [tourOpen, setTourOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('as-connect-nav-view') === 'compact');
  const [sectionOverrides, setSectionOverrides] = useState(readSectionPreferences);
  const mobileTrigger = useRef<HTMLButtonElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  const pageContent = useRef<HTMLDivElement>(null);
  const roleLabel = roleOptions.find((r) => r.value === user?.role)?.label || user?.role || '';
  const searching = navSearch.trim().length > 0;
  const searchResults = searching ? findNavigationPages(navSearch, permissions, user?.role) : [];
  const availableSections = portalSections.map(section => ({ ...section, pages: visiblePages(section, permissions) })).filter(section => section.pages.length);
  const tourSteps: PortalTourStep[] = [
    { route: '/', anchor: 'notifications', title: 'Уведомления', text: 'Здесь появляются новые поручения и изменения по вашим документам. Нажмите на уведомление, чтобы перейти к нужной карточке.' },
    { route: '/tasks?view=board', anchor: 'task-board', title: 'Доска задач', text: 'Переключитесь на доску, чтобы видеть задачи по статусам. Карточку можно открыть, чтобы прочитать поручение и обновить подзадачи.' },
  ];
  const availablePaths = new Set(availableSections.flatMap(section => section.pages.map(page => page.path)));
  const onMobileDestination = mobileDestinations.some(({ path }) => path === location.pathname);
  if (availablePaths.has('/service-docs')) tourSteps.push({ route: '/service-docs', anchor: 'new-document', title: 'Новый документ', text: 'Создайте заявление или служебный документ. После отправки маршрут покажет, у кого сейчас документ и какой этап следующий.' });
  if (user?.personId) tourSteps.push({ route: '/my-calendar?view=month', anchor: 'calendar-month', title: 'Календарь', text: 'В личном плане видны рабочие дни, подтверждённые отсутствия и сроки задач. Графики командировок и отпусков открываются здесь же, если у вас есть доступ.' });
  if (availablePaths.has('/community')) tourSteps.push({ route: '/community', anchor: 'new-chat', title: 'Новый чат', text: 'Создайте личный или групповой чат. В списке также доступны каналы и официальные новости.' });
  const startTour = () => { setMobileOpen(false); setTourOpen(true); };
  const selectDestination = () => {
    setNavSearch('');
    setMobileOpen(false);
  };

  useEffect(() => { localStorage.setItem('as-connect-nav-view', collapsed ? 'compact' : 'expanded'); }, [collapsed]);
  useEffect(() => { localStorage.setItem(sectionPreferenceKey, JSON.stringify(sectionOverrides)); }, [sectionOverrides]);
  useLayoutEffect(() => {
    const content = pageContent.current;
    if (!content) return;
    content.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (preference.matches || typeof content.animate !== 'function') return;
    const entry = content.animate([{ opacity: .84 }, { opacity: 1 }], {
      id: 'portal-page-enter', duration: 200, easing: 'cubic-bezier(.22, 1, .36, 1)',
    });
    const reduceMotion = () => { if (preference.matches) entry.cancel(); };
    preference.addEventListener('change', reduceMotion);
    return () => {
      entry.cancel();
      preference.removeEventListener('change', reduceMotion);
    };
  }, [location.pathname]);
  useEffect(() => {
    if (!mobileOpen) return;
    const phone = matchMedia('(max-width: 760px)');
    const closeOnDesktop = () => { if (!phone.matches) setMobileOpen(false); };
    phone.addEventListener('change', closeOnDesktop);
    const previousOverflow = document.body.style.overflow;
    const trigger = mobileTrigger.current;
    document.body.style.overflow = 'hidden';
    sidebar.current?.querySelector<HTMLButtonElement>('.portal-mobile-close')?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
      if (event.key === 'Tab') {
        const items = Array.from(sidebar.current?.querySelectorAll<HTMLElement>('a, button, input, select, summary') || []).filter((item) => item.getClientRects().length && !item.hasAttribute('disabled'));
        const first = items[0]; const last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => {
      phone.removeEventListener('change', closeOnDesktop);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKey);
      trigger?.focus();
    };
  }, [mobileOpen]);

  return (
    <div className={`app portal-app${collapsed ? ' sidebar-collapsed' : ''}${mobileOpen ? ' mobile-nav-open' : ''}`}>
      <a className="skip-content" href="#portal-content">Перейти к содержимому</a>
      <aside ref={sidebar} id="portal-navigation" className="portal-sidebar" role={mobileOpen ? 'dialog' : undefined} aria-modal={mobileOpen || undefined} aria-label="Навигация портала">
        <div className="portal-brand-row">
          <NavLink to="/" className="portal-brand" title="AS-Connect — Главная" onClick={() => setMobileOpen(false)}><Brand compact={collapsed && !mobileOpen} /></NavLink>
          <button type="button" className="portal-collapse" onClick={() => { setCollapsed(value => !value); setNavSearch(''); }} aria-label={collapsed ? 'Развернуть меню' : 'Свернуть меню'} aria-expanded={!collapsed} title={collapsed ? 'Развернуть меню' : 'Свернуть меню'}><ChevronLeft size={18} /></button>
          <button type="button" className="portal-mobile-close" onClick={() => setMobileOpen(false)} aria-label="Закрыть меню"><X size={20} /></button>
        </div>
        <SearchExpand className="portal-nav-search" fill aria-label="Поиск по навигации" placeholder="Страницы и реестры" value={navSearch} onValueChange={setNavSearch} onKeyDown={event => {
          if (event.key === 'Enter' && searchResults[0] && !event.nativeEvent.isComposing) {
            navigate(searchResults[0].path);
            selectDestination();
          }
        }} />
        <nav className="portal-nav" aria-label={searching ? 'Результаты поиска по навигации' : 'Разделы портала'}>
          {searching ? (searchResults.length ? searchResults.map(result => (
            <Link key={result.path} to={result.path} className="portal-nav-result" onClick={selectDestination} onPointerEnter={() => preloadPage(result.path)} onFocus={() => preloadPage(result.path)}>
              {result.label}<small>{result.section}</small>
            </Link>
          )) : <p className="portal-nav-empty" role="status">По этому запросу ничего не найдено.</p>) : navGroups.map(group => {
            const sections = group.sections.flatMap(id => availableSections.filter(section => section.id === id));
            return sections.length > 0 && <div className="portal-nav-group" key={group.title}>
              <div className="portal-nav-title">{group.title}</div>
              {sections.map(section => {
                const Icon = sectionIcons[section.id];
                const path = section.pages[0].path;
                const active = activeSection?.id === section.id;
                const hasPages = section.pages.length > 1;
                  const expanded = sectionOverrides[section.id] ?? (active && !(mobileOpen && onMobileDestination));
                const pagesId = `portal-pages-${section.id}`;
                return <div key={section.id}>
                  <div className="portal-nav-section-row">
                    <Link to={path} onClick={selectDestination} onPointerEnter={() => preloadPage(path)} onFocus={() => preloadPage(path)} title={section.label} aria-label={section.label} aria-current={active && !hasPages ? 'page' : undefined} className={`portal-nav-item${active ? ' active' : ''}`}>
                      <Icon size={18} strokeWidth={1.8} /><span>{section.label}</span>
                    </Link>
                    {hasPages && <button type="button" className="portal-nav-toggle" aria-controls={pagesId} aria-expanded={expanded}
                      aria-label={`${expanded ? 'Свернуть' : 'Раскрыть'} страницы раздела «${section.label}»`}
                      onClick={() => setSectionOverrides(previous => ({ ...previous, [section.id]: !expanded }))}>
                      <ChevronDown size={16} aria-hidden="true" />
                    </button>}
                  </div>
                  {hasPages && <div id={pagesId} className="portal-nav-disclosure" data-expanded={expanded} inert={!expanded}>
                    <div className="portal-nav-disclosure-clip">
                      <ul className="portal-nav-pages">
                        {section.pages.map(page => <li key={page.path}><NavLink to={page.path} end onClick={selectDestination} onPointerEnter={() => preloadPage(page.path)} onFocus={() => preloadPage(page.path)}>{page.label}</NavLink></li>)}
                      </ul>
                    </div>
                  </div>}
                </div>;
              })}
            </div>
          })}
        </nav>
        <div className="portal-sidebar-footer">
          <Link to="/profile" className="portal-profile" title={`${user?.name || ''} · ${roleLabel}`} aria-label="Мой профиль" onClick={() => setMobileOpen(false)}><div className="portal-avatar">{getInitials(user?.name)}</div><div className="portal-profile-text"><b>{user?.name || 'Пользователь'}</b><span>{roleLabel}</span></div></Link>
          {(demoMode || user?.testWorkflow) && <details className="portal-demo-role"><summary>{user?.testWorkflow ? 'Учебные роли' : 'Демо-режим'}</summary><RoleSwitcher /></details>}
          <div className="portal-utilities">
            <button type="button" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Переключить на дневную тему' : 'Переключить на ночную тему'} title={theme === 'dark' ? 'Дневная тема' : 'Ночная тема'}>{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}<span>{theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}</span></button>
            <button type="button" onClick={() => { logout(); navigate('/login'); }} aria-label="Выйти" title="Выйти"><LogOut size={18} /><span>Выйти</span></button>
          </div>
          <button className="portal-mobile-help" type="button" aria-label="Инструкция по порталу" onClick={startTour}><CircleHelp size={18} aria-hidden="true" />Инструкция по порталу</button>
        </div>
      </aside>
      <button type="button" className="portal-overlay" onClick={() => setMobileOpen(false)} aria-label="Закрыть меню" aria-hidden={!mobileOpen} disabled={!mobileOpen} tabIndex={-1} />
      <main className="main" data-page={location.pathname} data-section={activeSection?.id} inert={mobileOpen}>
        <header className="portal-topbar">
          {trainingMode && <span className="portal-training-label" aria-label="Учебный режим">Учебный<span> режим</span></span>}
          <SectionNavigation />
          <div className="portal-topbar-actions">
            <button type="button" className="portal-topbar-notifications" data-tour="help" aria-label="Инструкция по порталу" title="Инструкция по порталу" onClick={startTour}><CircleHelp size={18} aria-hidden="true" /></button>
            <Link to="/notifications" data-tour="notifications" className="portal-topbar-notifications" data-unread={unreadCount > 0 || undefined} aria-label={`Уведомления${unreadCount ? `: ${unreadCount} непрочитанных` : ''}`} title="Уведомления"><NotificationIcon size={18} aria-hidden="true" /></Link>
            <Link to="/profile" className="portal-topbar-profile" aria-label="Мой профиль" title={user?.name}><span className="portal-avatar">{getInitials(user?.name)}</span></Link>
          </div>
        </header>
        <section id="portal-content" tabIndex={-1} className="content" data-scrollbar={location.pathname === '/tasks' ? 'hidden' : undefined}><div ref={pageContent} className="section-page-content">{children}</div></section>
      </main>
      <nav className="portal-bottom-nav" aria-label="Быстрая навигация" inert={mobileOpen}>
        {mobileDestinations.filter(({ path }) => availablePaths.has(path)).map(({ path, label, icon: Icon }) => {
          const current = location.pathname === path || (path === '/service-docs' && location.pathname === '/documents/new');
          return <Link key={path} to={path === calendarPath ? `${path}?view=agenda` : path} aria-current={current ? 'page' : undefined}>
            <span><Icon size={21} strokeWidth={1.8} aria-hidden="true" /></span>{label}
          </Link>;
        })}
        <button ref={mobileTrigger} type="button" onClick={() => setMobileOpen(true)} aria-label="Открыть меню" aria-expanded={mobileOpen} aria-controls="portal-navigation">
          <span><Grid2X2 size={21} aria-hidden="true" /></span>Ещё
        </button>
      </nav>
      <NotificationToasts key={`notifications-${user?.id}`} items={notifications.data} userId={user?.id} />
      {user && <DeviceAlertEvents key={`device-alerts-${user.id}`} userId={user.id} items={notifications.data} navigate={navigate} />}
      <EmployeeWelcome key={`welcome-${user?.id}`} onStartTour={startTour} />
      {tourOpen && <PortalTour steps={tourSteps} onClose={() => setTourOpen(false)} />}
      <TableExpandControls />
      <Suspense fallback={null}><GlobalCommunityCalls /></Suspense>
    </div>
  );
}
