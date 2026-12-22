import { useRef, useState, type ComponentPropsWithoutRef } from 'react';
import { Search, X } from '../icons';

type SearchProps = Omit<ComponentPropsWithoutRef<'input'>, 'type' | 'value' | 'onChange'> & {
  value: string;
  onValueChange: (value: string) => void;
  fill?: boolean;
};

export function SearchExpand({ value, onValueChange, onKeyDown, placeholder, disabled, className = '', fill = false, hidden, id, 'aria-label': label, ...props }: SearchProps) {
  const input = useRef<HTMLInputElement>(null);
  const [active, setActive] = useState(false);
  const expanded = active || Boolean(value);
  const name = label || placeholder || 'Поиск';
  if (hidden) return null;

  return <span className={`search-expand ${className}`.trim()} data-expanded={expanded} data-fill={fill}
    onFocus={() => setActive(true)}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setActive(false); }}>
    <span className="search-expand-icon" aria-hidden="true"><Search size={16} /></span>
    <input {...props} ref={input} id={id} type="search" aria-label={name} placeholder={expanded ? placeholder : 'Поиск'}
      disabled={disabled} value={value} onChange={event => onValueChange(event.target.value)} onKeyDown={event => {
        onKeyDown?.(event);
        if (!event.defaultPrevented && event.key === 'Escape' && !event.nativeEvent.isComposing && !value) {
          event.preventDefault();
          event.stopPropagation();
          event.currentTarget.blur();
        }
      }} />
    {value && !disabled && <button type="button" className="search-expand-clear" aria-label="Очистить поиск" onClick={() => {
      onValueChange('');
      input.current?.focus();
    }}><X size={15} aria-hidden="true" /></button>}
  </span>;
}
