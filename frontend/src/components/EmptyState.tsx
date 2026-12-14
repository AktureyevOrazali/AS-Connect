import type { ReactNode } from 'react';

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <section className="ui-empty-state" role="status"><h3>{title}</h3>{description && <p>{description}</p>}{action && <div className="ui-empty-state-actions">{action}</div>}</section>;
}
