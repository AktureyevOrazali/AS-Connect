import type { CSSProperties } from 'react';

export function contentLayout(count: number, kind: 'table' | 'cards' | 'dashboard' | 'calendar') {
  return {
    'data-content': kind,
    'data-density': count === 0 ? 'empty' : count <= 4 ? 'sparse' : count <= 12 ? 'regular' : 'dense',
    style: { '--content-rows': Math.max(1, Math.min(count, 12)) } as CSSProperties,
  };
}
