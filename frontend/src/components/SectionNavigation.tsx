import { NavLink, useLocation } from 'react-router-dom';
import { sectionForPath, visiblePages } from '../router/sections';
import { preloadPage } from '../router/pages';
import { useAuthStore } from '../store/auth';
import { useEffect, useRef } from 'react';
import './SectionNavigation.css';

export function SectionNavigation({ unreadCount = 0 }: { unreadCount?: number }) {
  const { pathname } = useLocation();
  const permissions = useAuthStore(state => state.user?.permissions || []);
  const section = sectionForPath(pathname);
  const navigation = useRef<HTMLElement>(null);
  useEffect(() => {
    navigation.current?.querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [pathname]);
  if (!section) return null;
  const pages = visiblePages(section, permissions);
  if (!pages.length) return null;
  return <div className="section-navigation" data-section={section.id}>
    <div className="section-navigation-heading"><h1>{section.label}</h1></div>
    <nav ref={navigation} className="section-navigation-links" aria-label={`Страницы раздела «${section.label}»`}>
      {pages.map(page => <NavLink key={page.path} to={page.path} end title={page.label} onPointerEnter={() => preloadPage(page.path)} onFocus={() => preloadPage(page.path)} className={({ isActive }) => `section-navigation-link${isActive ? ' active' : ''}`}>
        <span className="section-navigation-label">{page.label}</span>{page.path === '/notifications' && unreadCount > 0 && <span className="notification-count" aria-label="Непрочитанные уведомления">{unreadCount}</span>}
      </NavLink>)}
    </nav>
  </div>;
}
