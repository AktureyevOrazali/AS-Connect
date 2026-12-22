import type { ComponentPropsWithoutRef } from 'react';

export function ToggleSquash({ className, ...props }: Omit<ComponentPropsWithoutRef<'input'>, 'type' | 'role'>) {
  return <span className="toggle-squash">
    <input {...props} className={className} type="checkbox" role="switch" />
    <span className="toggle-squash-track" aria-hidden="true" />
  </span>;
}
