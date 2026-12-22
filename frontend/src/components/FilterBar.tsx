import { useState, type ReactNode } from 'react';
import { SlidersHorizontal } from '../icons';
import { DialogShell } from './DialogShell';

export function FilterBar({ search, quickFilters, children, activeCount = 0, onReset, trailing, title = 'Фильтры', showFilters = true }: {
  search: ReactNode;
  quickFilters?: ReactNode;
  children: ReactNode;
  activeCount?: number;
  onReset: () => void;
  trailing?: ReactNode;
  title?: string;
  showFilters?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return <div className="filter-bar">
    {search && <div className="filter-bar-search">{search}</div>}
    {quickFilters}
    {showFilters && <button type="button" className={`filter-bar-toggle${activeCount ? ' is-active' : ''}`} onClick={() => setOpen(true)} aria-label={`${title}${activeCount ? `: ${activeCount}` : ''}`}>
      <SlidersHorizontal size={15} />Фильтры{activeCount > 0 && <span>{activeCount}</span>}
    </button>}
    {trailing}
    {open && <DialogShell isOpen onClose={() => setOpen(false)} title={title} className="modal filter-dialog">
      <div className="modal-body filter-dialog-fields">{children}</div>
      <div className="modal-foot"><button type="button" className="btn btn-light" onClick={onReset}>Сбросить</button><button type="button" className="btn btn-primary" onClick={() => setOpen(false)}>Готово</button></div>
    </DialogShell>}
  </div>;
}
