import type { ReactNode } from 'react';

export function PageToolbar({ children, actions }: { children: ReactNode; actions: ReactNode }) {
  return <div className="page-toolbar">
    <div className="page-toolbar-tabs">{children}</div>
    <div className="page-toolbar-actions">{actions}</div>
  </div>;
}
