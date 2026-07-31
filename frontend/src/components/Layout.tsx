import { NavLink, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/auth';
import type { ReactNode } from 'react';
import { LogOut, Search, Menu } from 'lucide-react';
import { useState } from 'react';

interface LayoutProps {
  children: ReactNode;
}

interface NavItem {
  path: string;
  label: string;
  icon: string;
  badge?: number;
}

const navGroups: { title: string; items: NavItem[] }[] = [
  {
    title: 'Основное',
    items: [
      { path: '/', label: 'Главная', icon: '▦' },
      { path: '/service-docs', label: 'Служебные документы', icon: '✉' },
      { path: '/trips', label: 'Командировки', icon: '✈' },
      { path: '/vacations', label: 'График отпусков', icon: '▤' },
    ],
  },
  {
    title: 'HR и оплата труда',
    items: [
      { path: '/hr', label: 'HR и оплата труда', icon: '♜' },
      { path: '/leaves', label: 'Заявления', icon: '◷' },
    ],
  },
  {
    title: 'Табель и рабочее время',
    items: [
      { path: '/timesheet', label: 'Табель', icon: '🕒' },
      { path: '/timesheet-settings', label: 'Настройки табеля', icon: '⚙' },
    ],
  },
  {
    title: 'Аналитика',
    items: [{ path: '/reports', label: 'Сводные отчеты', icon: '▥' }],
  },
  {
    title: 'Контроль',
    items: [
      { path: '/audit', label: 'Журнал действий', icon: '◎' },
      { path: '/meetings', label: 'Протоколы собраний', icon: '📝' },
    ],
  },
  {
    title: 'Справочники и номенклатура',
    items: [
      { path: '/people', label: 'Физические лица', icon: '♙' },
      { path: '/catalog', label: 'Номенклатура', icon: '⌘' },
      { path: '/branches', label: 'Филиалы', icon: '⌂' },
      { path: '/departments', label: 'Подразделения', icon: '⊞' },
      { path: '/organizations', label: 'Организации', icon: '⌘' },
    ],
  },
  {
    title: 'Система',
    items: [{ path: '/about', label: 'О программе', icon: 'ℹ' }],
  },
];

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
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleNavClick = () => {
    setMobileOpen(false);
  };

  return (
    <div className="app">
      <aside className={`sidebar${mobileOpen ? ' open' : ''}`}>
        <div className="brand">
          <img src="/img/logo.png" alt="AS-Connect" className="brand-logo-img" />
          <h1>Внутренний портал</h1>
          <span>AS-Connect</span>
        </div>

        {navGroups.map((group) => (
          <div key={group.title}>
            <div className="nav-title">{group.title}</div>
            {group.items.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                onClick={handleNavClick}
                className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
              >
                <span className="nav-icon">{item.icon}</span>
                {item.label}
                {item.badge ? <span className="badge">{item.badge}</span> : null}
              </NavLink>
            ))}
          </div>
        ))}

        <div className="sidebar-note">
          <b>{user?.role || 'Гость'}</b>
          <span>{user?.email || ''}</span>
        </div>
      </aside>

      <div
        className={`sidebar-overlay${mobileOpen ? ' show' : ''}`}
        onClick={() => setMobileOpen(false)}
      />

      <main className="main">
        <header className="topbar">
          <div className="top-left">
            <button
              type="button"
              className="menu-btn"
              onClick={() => setMobileOpen(true)}
              aria-label="Открыть меню"
            >
              <Menu size={18} />
            </button>
            <div className="search">
              <Search size={16} color="#64748b" />
              <input placeholder="Поиск документов..." />
            </div>
          </div>
          <div className="top-actions">
            <div className="user">
              <div className="avatar">{getInitials(user?.name)}</div>
              <div className="user-info">
                <b>{user?.name || '—'}</b>
                <span>{user?.role || ''}</span>
              </div>
            </div>
            <button className="logout" onClick={handleLogout}>
              <LogOut size={14} />
              <span>Выйти</span>
            </button>
          </div>
        </header>

        <section className="content">{children}</section>
      </main>
    </div>
  );
}
