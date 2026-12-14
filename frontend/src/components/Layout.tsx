import { MagnifyingDock } from './bencho/MagnifyingDock';
import { NotificationToasts } from './bencho/NotificationToasts';
import { DeviceAlertEvents } from './DeviceAlertEvents';
import { useDeviceAlerts } from '../store/deviceAlerts';
import { EmployeeWelcome } from './EmployeeWelcome';
import { PortalTour, type PortalTourStep } from './PortalTour';
import { CircleHelp } from 'lucide-react';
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
  Menu,
  LayoutDashboard,
  FileText,
  Clock,
  Settings,
  BarChart3,
  Contact,
  Landmark,
  Briefcase,
  Sun,
  Moon,
  MessageCircle,
  Bell,
  ChevronDown,
  ChevronLeft,
  X,
  Search,
  type LucideIcon,
} from '../icons';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Brand } from './Brand';
import { demoMode } from '../config';
import { findNavigationPages, portalSections, sectionForPath, visiblePages } from '../router/sections';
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
  time: Clock, finance: Briefcase, analytics: BarChart3,
  communication: MessageCircle, directories: Landmark, system: Settings,
};

const navGroups = [
  { title: 'Работа', sections: ['workspace', 'documents', 'employees', 'communication'] },
  { title: 'Учёт и отчётность', sections: ['time', 'finance', 'analytics'] },
  { title: 'Управление', sections: ['directories', 'system'] },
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
];

function RoleSwitcher() {
  const { alert } = useFeedback();
  const { user, login } = useAuthStore();
  const [isLoading, setIsLoading] = useState(false);

  const handleChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const email = e.target.value;
    if (!email || email === user?.email) return;

    setIsLoading(true);
    try {
      const response = await authApi.login({ email, password: 'demo123', demo: true });
      login(response.access_token, response.user);
      window.location.reload();
    } catch (err: any) {
      console.error('Role switch failed', err);
      alert(err.response?.data?.message || 'Не удалось сменить роль');
    } finally {
      setIsLoading(false);
    }
  };

  const currentEmail = roleOptions.find((role) => user?.isDemo ? role.value === user.role : role.email === user?.email)?.email || '';

  return (
    <div className="role-switcher">
      <label htmlFor="role-switcher">{isLoading ? 'Смена роли...' : 'Текущая роль'}</label>
      <select id="role-switcher" value={currentEmail} onChange={handleChange} disabled={isLoading}>
        {!currentEmail && <option value="">{roleOptions.find((role) => role.value === user?.role)?.label || 'Текущий пользователь'}</option>}
        {roleOptions.map((role) => (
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
  if (availablePaths.has('/service-docs')) tourSteps.push({ route: '/service-docs', anchor: 'new-document', title: 'Новый документ', text: 'Создайте заявление или служебный документ. После отправки маршрут покажет, у кого сейчас документ и какой этап следующий.' });
  if (user?.personId) tourSteps.push({ route: '/my-calendar', anchor: 'calendar-month', title: 'Мой календарь', text: 'Выберите месяц, чтобы увидеть рабочие дни, подтверждённые отпуска, командировки и сроки задач.' });
  if (availablePaths.has('/community')) tourSteps.push({ route: '/community', anchor: 'new-chat', title: 'Новый чат', text: 'Создайте личный или групповой чат. В списке также доступны каналы и официальные новости.' });
  const startTour = () => { setMobileOpen(false); setTourOpen(true); };
  const selectDestination = () => {
    setNavSearch('');
    setMobileOpen(false);
  };

  useEffect(() => { localStorage.setItem('as-connect-nav-view', collapsed ? 'compact' : 'expanded'); }, [collapsed]);
  useEffect(() => { localStorage.setItem(sectionPreferenceKey, JSON.stringify(sectionOverrides)); }, [sectionOverrides]);
  useEffect(() => { pageContent.current?.scrollTo({ top: 0, left: 0, behavior: 'instant' }); }, [location.pathname]);
  useEffect(() => {
    const animation = pageContent.current?.animate(
      [{ opacity: .5, translate: '0 8px' }, { opacity: 1, translate: '0 0' }],
      { duration: 300, easing: 'ease-out' },
    );
    return () => animation?.cancel();
  }, [location.pathname]);
  useEffect(() => {
    if (!mobileOpen) return;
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
    return () => { document.body.style.overflow = previousOverflow; document.removeEventListener('keydown', handleKey); trigger?.focus(); };
  }, [mobileOpen]);

  return (
    <div className={`app portal-app${collapsed ? ' sidebar-collapsed' : ''}${mobileOpen ? ' mobile-nav-open' : ''}`}>
      <a className="skip-content" href="#portal-content">Перейти к содержимому</a>
      <button ref={mobileTrigger} type="button" className="portal-mobile-trigger" onClick={() => setMobileOpen(true)} aria-label="Открыть меню" aria-expanded={mobileOpen} aria-controls="portal-navigation"><Menu size={20} /></button>
      <aside ref={sidebar} id="portal-navigation" className="portal-sidebar" aria-label="Навигация портала">
        <div className="portal-brand-row">
          <NavLink to="/" className="portal-brand" title="AS-Connect — Главная" onClick={() => setMobileOpen(false)}><Brand compact={collapsed && !mobileOpen} /></NavLink>
          <button type="button" className="portal-collapse" onClick={() => { setCollapsed(value => !value); setNavSearch(''); }} aria-label={collapsed ? 'Развернуть меню' : 'Свернуть меню'} aria-expanded={!collapsed} title={collapsed ? 'Развернуть меню' : 'Свернуть меню'}><ChevronLeft size={18} /></button>
          <button type="button" className="portal-mobile-close" onClick={() => setMobileOpen(false)} aria-label="Закрыть меню"><X size={20} /></button>
        </div>
        <div className="portal-nav-search"><Search size={16} aria-hidden="true" /><input type="search" aria-label="Поиск по навигации" placeholder="Страницы и реестры" value={navSearch} onChange={event => setNavSearch(event.target.value)} onKeyDown={event => {
          if (event.key === 'Enter' && searchResults[0] && !event.nativeEvent.isComposing) {
            navigate(searchResults[0].path);
            selectDestination();
          }
        }} /></div>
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
                const expanded = sectionOverrides[section.id] ?? active;
                const pagesId = `portal-pages-${section.id}`;
                return <div key={section.id}>
                  <div className="portal-nav-section-row">
                    <Link to={path} onClick={selectDestination} onPointerEnter={() => preloadPage(path)} onFocus={() => preloadPage(path)} title={section.label} aria-label={section.label} aria-current={active && !hasPages ? 'page' : undefined} className={`portal-nav-item${active ? ' active' : ''}`}>
                      <Icon size={18} strokeWidth={1.8} /><span>{section.label}</span>{section.id === 'workspace' && unreadCount > 0 && <b className="notification-count" aria-label="Непрочитанные уведомления">{unreadCount > 99 ? '99+' : unreadCount}</b>}
                    </Link>
                    {hasPages && <button type="button" className="portal-nav-toggle" aria-controls={pagesId} aria-expanded={expanded}
                      aria-label={`${expanded ? 'Свернуть' : 'Раскрыть'} страницы раздела «${section.label}»`}
                      onClick={() => setSectionOverrides(previous => ({ ...previous, [section.id]: !expanded }))}>
                      <ChevronDown size={16} aria-hidden="true" />
                    </button>}
                  </div>
                  {hasPages && <ul id={pagesId} className="portal-nav-pages" hidden={!expanded}>
                    {section.pages.map(page => <li key={page.path}><NavLink to={page.path} end onClick={selectDestination} onPointerEnter={() => preloadPage(page.path)} onFocus={() => preloadPage(page.path)}>{page.label}</NavLink></li>)}
                  </ul>}
                </div>;
              })}
            </div>
          })}
        </nav>
        <div className="portal-sidebar-footer">
          <Link to="/profile" className="portal-profile" title={`${user?.name || ''} · ${roleLabel}`} aria-label="Мой профиль" onClick={() => setMobileOpen(false)}><div className="portal-avatar">{getInitials(user?.name)}</div><div className="portal-profile-text"><b>{user?.name || 'Пользователь'}</b><span>{roleLabel}</span></div></Link>
          {demoMode && <details className="portal-demo-role"><summary>Демо-режим</summary><RoleSwitcher /></details>}
          <div className="portal-utilities">
            <button type="button" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Переключить на дневную тему' : 'Переключить на ночную тему'} title={theme === 'dark' ? 'Дневная тема' : 'Ночная тема'}>{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}<span>{theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}</span></button>
            <button type="button" onClick={() => { logout(); navigate('/login'); }} aria-label="Выйти" title="Выйти"><LogOut size={18} /><span>Выйти</span></button>
          </div>
        </div>
      </aside>
      <button type="button" className="portal-overlay" onClick={() => setMobileOpen(false)} aria-label="Закрыть меню" aria-hidden={!mobileOpen} disabled={!mobileOpen} tabIndex={-1} />
      <main className="main" data-page={location.pathname} data-section={activeSection?.id}>
        <header className="portal-topbar">
          <SectionNavigation unreadCount={unreadCount} />
          {location.pathname === '/people' && <MagnifyingDock inline />}
          <div className="portal-topbar-actions"><button type="button" className="portal-topbar-notifications" data-tour="help" aria-label="Инструкция по порталу" title="Инструкция по порталу" onClick={startTour}><CircleHelp size={18} /></button><Link to="/notifications" data-tour="notifications" className="portal-topbar-notifications" aria-label={`Уведомления${unreadCount ? `: ${unreadCount} непрочитанных` : ''}`} title="Уведомления"><Bell size={18} />{unreadCount > 0 && <span>{unreadCount}</span>}</Link><Link to="/profile" className="portal-topbar-profile" aria-label="Мой профиль" title={user?.name}><span className="portal-avatar">{getInitials(user?.name)}</span></Link></div>
        </header>
        <section id="portal-content" tabIndex={-1} className="content"><div ref={pageContent} className="section-page-content">{children}</div></section>
      </main>
      {location.pathname !== '/people' && <MagnifyingDock />}
      <NotificationToasts key={user?.id} items={notifications.data} onNavigate={navigate} />
      {user && <DeviceAlertEvents key={user.id} userId={user.id} items={notifications.data} navigate={navigate} />}
      <EmployeeWelcome key={`welcome-${user?.id}`} onStartTour={startTour} />
      {tourOpen && <PortalTour steps={tourSteps} onClose={() => setTourOpen(false)} />}
      <TableExpandControls />
      <Suspense fallback={null}><GlobalCommunityCalls /></Suspense>
    </div>
  );
}
