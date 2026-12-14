import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { LayoutDashboard, ListTodo, CalendarDays, Bell } from 'lucide-react';
import { useAuthStore } from '../../store/auth';
import { canAccessPath } from '../../router/sections';

const links = [{ href: '/', label: 'Рабочий стол', Icon: LayoutDashboard }, { href: '/tasks', label: 'Задачи', Icon: ListTodo }, { href: '/my-calendar', label: 'Календарь', Icon: CalendarDays }, { href: '/notifications', label: 'Уведомления', Icon: Bell }];
// Bencho Magnifying dock pattern; scale affects icons, never the hit targets.
export function MagnifyingDock({ inline = false }: { inline?: boolean }) {
  const [at, setAt] = useState<number | null>(null);
  const permissions = useAuthStore(state => state.user?.permissions || []);
  return <nav className={`bencho-dock${inline ? ' bencho-dock-inline' : ''}`} aria-label="Быстрый доступ" onPointerLeave={() => setAt(null)}>{links.filter(link => canAccessPath(link.href, permissions)).map(({ href, label, Icon }, index) => <NavLink key={href} to={href} end aria-label={label} title={label} onPointerEnter={() => setAt(index)} onFocus={() => setAt(index)} onBlur={() => setAt(null)}><Icon size={20} style={{ transform: `scale(${at === null ? 1 : Math.abs(at - index) === 0 ? 1.4 : Math.abs(at - index) === 1 ? 1.12 : 1})` }} /><span>{label}</span></NavLink>)}</nav>;
}
