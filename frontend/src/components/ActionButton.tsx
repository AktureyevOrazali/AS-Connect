import { Children, isValidElement, useContext, type ComponentPropsWithRef, type ReactNode } from 'react';
import { DialogActionContext } from './DialogActionContext';
import './ActionButton.css';

function textOf(children: ReactNode): string {
  return Children.toArray(children).map(child => typeof child === 'string' || typeof child === 'number' ? String(child)
    : isValidElement<{ children?: ReactNode }>(child) ? textOf(child.props.children) : '').join(' ').replace(/\s+/g, ' ').trim();
}

function existingIcon(children: ReactNode): ReactNode {
  for (const child of Children.toArray(children)) {
    if (!isValidElement<{ size?: number; children?: ReactNode }>(child)) continue;
    if (child.type === 'svg' || (typeof child.type !== 'string' && child.props.size !== undefined)) return child;
    const nested = existingIcon(child.props.children);
    if (nested) return nested;
  }
  return null;
}

type ActionButtonProps = ComponentPropsWithRef<'button'> & { icon?: ReactNode };

export function ActionButton({ children, icon: suppliedIcon, className = '', title, ...props }: ActionButtonProps) {
  const inDialog = useContext(DialogActionContext);
  const visibleText = textOf(children);
  const label = props['aria-label'] || textOf(children) || title || '';
  const icon = suppliedIcon || existingIcon(children);
  const isProminent = /(?:^|\s)btn-(?:primary|success|warning|danger)(?:\s|$)/.test(className);
  if (visibleText && (inDialog || isProminent)) return <button {...props} title={title} aria-label={props['aria-label']}
    className={`${className} action-label-button`}>
    {icon && <span className="action-icon" aria-hidden="true">{icon}</span>}
    <span>{visibleText}</span>
  </button>;
  // Unrecognised actions retain their label instead of receiving an ambiguous symbol.
  return <button {...props} title={title || label} aria-label={label || undefined}
    className={`${className}${icon ? ' action-icon-button' : ''}`}>
    {icon ? <span className="action-icon" aria-hidden="true">{icon}</span> : children}
  </button>;
}
