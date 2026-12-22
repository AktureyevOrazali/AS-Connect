import { useLayoutEffect, useRef, type ComponentPropsWithoutRef, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useSurfaceExit } from '../hooks/useSurfaceExit';

type Props = ComponentPropsWithoutRef<'div'> & {
  anchor: RefObject<HTMLButtonElement | null>;
  onDismiss: () => void;
  initialFocus?: 'first' | 'last';
};

export function AnchoredPopup({ anchor, onDismiss, initialFocus = 'first', role, className = '', children, ...props }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const panelRef = useSurfaceExit(panel, 'popup');
  const dismiss = useRef(onDismiss);
  useLayoutEffect(() => { dismiss.current = onDismiss; }, [onDismiss]);

  useLayoutEffect(() => {
    const trigger = anchor.current;
    const popup = panel.current;
    if (!trigger || !popup) return;

    const options = () => Array.from(popup.querySelectorAll<HTMLElement>('button, a[href], input'))
      .filter(item => !item.matches(':disabled') && item.getClientRects().length);
    const restore = () => trigger.focus({ preventScroll: true });
    const place = () => {
      const rect = trigger.getBoundingClientRect();
      const viewport = window.visualViewport;
      const leftEdge = (viewport?.offsetLeft ?? 0) + 8;
      const topEdge = (viewport?.offsetTop ?? 0) + 8;
      const rightEdge = leftEdge + (viewport?.width ?? document.documentElement.clientWidth) - 16;
      const bottomEdge = topEdge + (viewport?.height ?? document.documentElement.clientHeight) - 16;
      if (rect.bottom < topEdge || rect.top > bottomEdge || !trigger.getClientRects().length) {
        dismiss.current();
        return;
      }
      const gap = 6;
      popup.style.maxWidth = `${rightEdge - leftEdge}px`;
      const width = popup.offsetWidth;
      const height = popup.scrollHeight + (popup.offsetHeight - popup.clientHeight);
      const below = Math.max(0, bottomEdge - rect.bottom - gap);
      const above = Math.max(0, rect.top - topEdge - gap);
      const opensUp = height > below && above > below;
      const available = opensUp ? above : below;
      const left = Math.max(leftEdge, Math.min(rect.right - width, rightEdge - width));
      const top = opensUp ? rect.top - gap - Math.min(height, available) : rect.bottom + gap;
      const origin = Math.max(0, Math.min(width, (rect.left + rect.right) / 2 - left));
      Object.assign(popup.style, {
        left: `${left}px`, top: `${top}px`, maxHeight: `${available}px`,
        transformOrigin: `${origin}px ${opensUp ? 'bottom' : 'top'}`, visibility: 'visible',
      });
      popup.dataset.side = opensUp ? 'top' : 'bottom';
    };

    place();
    if (role === 'menu') popup.querySelectorAll<HTMLElement>('button, a[href]').forEach(item => {
      item.setAttribute('role', 'menuitem');
      item.tabIndex = -1;
    });
    (initialFocus === 'last' ? options().at(-1) : options()[0])?.focus({ preventScroll: true });
    const resize = new ResizeObserver(place);
    resize.observe(trigger);
    resize.observe(popup);
    const visibility = new IntersectionObserver(([entry]) => {
      if (entry && !entry.isIntersecting) dismiss.current();
    });
    visibility.observe(trigger);
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !popup.contains(event.target) && !trigger.contains(event.target)) dismiss.current();
    };
    const keys = (event: KeyboardEvent) => {
      if (!popup.contains(document.activeElement) && document.activeElement !== trigger) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        dismiss.current();
        restore();
      }
      if (event.key === 'Tab') {
        if (role !== 'menu') {
          const list = options();
          const current = list.findIndex(item => item === document.activeElement);
          const next = list[current + (event.shiftKey ? -1 : 1)];
          if (current >= 0 && next) {
            event.preventDefault();
            next.focus();
            return;
          }
        }
        restore();
        dismiss.current();
        return;
      }
      if (role !== 'menu') return;
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const items = options();
      const current = items.findIndex(item => item === document.activeElement);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
        : current < 0 ? (event.key === 'ArrowDown' ? 0 : items.length - 1)
        : (current + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items[next]?.focus();
    };
    const viewport = window.visualViewport;
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    viewport?.addEventListener('resize', place);
    viewport?.addEventListener('scroll', place);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', keys, true);
    return () => {
      resize.disconnect();
      visibility.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      viewport?.removeEventListener('resize', place);
      viewport?.removeEventListener('scroll', place);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', keys, true);
    };
  }, [anchor, initialFocus, role]);

  return createPortal(<div {...props} ref={panelRef} role={role} className={`anchored-popup ${className}`.trim()}
    style={{ visibility: 'hidden', ...props.style }} onBlur={event => {
      props.onBlur?.(event);
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget) && event.relatedTarget !== anchor.current) dismiss.current();
    }}>{children}</div>, anchor.current?.closest('.ui-dialog-overlay') ?? document.body);
}
