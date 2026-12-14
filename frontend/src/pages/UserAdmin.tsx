import { Navigate } from 'react-router-dom';
// Keep saved links working; access and roles are edited on the employee card.
export function UserAdminPage() { return <Navigate to="/people" replace />; }
