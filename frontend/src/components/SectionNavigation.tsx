import { NavLink, useLocation } from 'react-router-dom';
import { sectionForPath, visiblePages } from '../router/sections';
import { preloadPage } from '../router/pages';
import { useAuthStore } from '../store/auth';
import { useEffect, useRef } from 'react';
import { PillGlide } from './PillGlide';
import './SectionNavigation.css';

export function SectionNavigation() {
  const { pathname } = useLocation();
  const permissions = useAuthStore(state => state.user?.permissions || []);
  const section = sectionForPath(pathname);
  const navigation = useRef<HTMLElement>(null);
  useEffect(() => {
    const strip = navigation.current;
    const active = strip?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!strip || !active) return;
    const start = active.offsetLeft - 8;
    const end = active.offsetLeft + active.offsetWidth + 8;
    if (start < strip.scrollLeft) strip.scrollLeft = start;
    else if (end > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = end - strip.clientWidth;
  }, [pathname]);
  if (!section) return null;
  const visible = visiblePages(section, permissions);
  if (!visible.length) return null;
  const pages = visible.filter(page => pathname !== '/service-docs' || page.path !== pathname);
  const mobileTitle = pathname === '/' ? 'AS-Connect'
    : pathname === '/service-docs' ? section.label
    : visible.find(page => page.path === pathname)?.label || section.label;
  return <div className="section-navigation" data-section={section.id}>
    <div className="section-navigation-heading"><h1><span className="section-desktop-title">{section.label}</span><span className="section-mobile-title">{pathname === '/' && <img src="/brand/as-connect-mark.svg" alt="" width={26} height={26} />}{mobileTitle}</span></h1></div>
    {(pages.length > 1 || (pages.length === 1 && pages[0].label !== section.label)) && <PillGlide key={section.id} as="nav" containerRef={navigation} className="section-navigation-links" aria-label={`Страницы раздела «${section.label}»`}>
      {pages.map(page => <NavLink key={page.path} to={page.path} end title={page.label} onPointerEnter={() => preloadPage(page.path)} onFocus={() => preloadPage(page.path)} className={({ isActive }) => `section-navigation-link${isActive ? ' active' : ''}`}>
        <span className="section-navigation-label">{page.label}</span>
      </NavLink>)}
    </PillGlide>}
  </div>;
}
