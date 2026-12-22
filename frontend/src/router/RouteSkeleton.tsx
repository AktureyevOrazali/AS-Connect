import { useLocation } from 'react-router-dom';
import { LoadingSkeleton, type SkeletonVariant } from '../components/LoadingSkeleton';

const routeSkeletons: Partial<Record<string, SkeletonVariant>> = {
  '/': 'cards', '/honor-board': 'cards', '/finance': 'cards', '/spending': 'cards', '/approval-routes': 'cards',
  '/community': 'chat', '/my-calendar': 'calendar', '/trip-calendar': 'calendar', '/vacations': 'calendar',
  '/profile': 'form', '/integrations': 'form', '/documents/new': 'form',
  '/tasks': 'list', '/notifications': 'list', '/attention': 'list', '/about': 'list',
};

export function RouteSkeleton() {
  const { pathname } = useLocation();
  if (pathname === '/register' || pathname === '/login') return <div className="auth-loading"><LoadingSkeleton variant="form" rows={5} /></div>;
  const variant = pathname.startsWith('/verify-document/') ? 'form' : routeSkeletons[pathname] || 'table';
  return <LoadingSkeleton variant={variant} rows={variant === 'cards' ? 3 : variant === 'calendar' ? 4 : 5} toolbar />;
}
