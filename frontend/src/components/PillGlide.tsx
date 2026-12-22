import { useLayoutEffect, useRef, type ComponentPropsWithoutRef, type RefObject } from 'react';

type GlideElement = HTMLDivElement | HTMLElement;

export function PillGlide({ as = 'div', className = '', children, containerRef, ...props }: ComponentPropsWithoutRef<'div'> & {
  as?: 'div' | 'nav';
  containerRef?: RefObject<HTMLElement | null>;
}) {
  const container = useRef<GlideElement | null>(null);
  const indicator = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const root = container.current;
    const pill = indicator.current;
    if (!root || !pill) return;

    function measure() {
      if (!root || !pill) return;
      const active = root.querySelector<HTMLElement>(':scope > [aria-current="page"], :scope > [aria-pressed="true"], :scope > [aria-selected="true"]');
      pill.style.opacity = active?.offsetWidth ? '1' : '0';
      if (!active?.offsetWidth) return;
      pill.style.translate = `${active.offsetLeft}px ${active.offsetTop}px`;
      pill.style.width = `${active.offsetWidth}px`;
      pill.style.height = `${active.offsetHeight}px`;
    }

    const resize = new ResizeObserver(measure);
    function observeItems() {
      if (!root) return;
      resize.disconnect();
      resize.observe(root);
      for (const item of root.children) if (item !== pill) resize.observe(item);
      measure();
    }

    observeItems();
    const changes = new MutationObserver(records => {
      if (records.some(record => record.type === 'childList' && record.target === root)) observeItems();
      else measure();
    });
    changes.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-current', 'aria-pressed', 'aria-selected'] });
    const ready = requestAnimationFrame(() => { pill.dataset.ready = ''; });
    return () => { cancelAnimationFrame(ready); resize.disconnect(); changes.disconnect(); };
  }, []);

  const Container = as;
  return <Container {...props} ref={element => {
    container.current = element;
    if (containerRef) containerRef.current = element;
  }} className={`${className} pill-glide`.trim()}>
    <span ref={indicator} className="pill-glide-indicator" aria-hidden="true" />
    {children}
  </Container>;
}
