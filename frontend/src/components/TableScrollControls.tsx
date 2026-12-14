import { ChevronLeft, ChevronRight } from '../icons';
import { useEffect, useState, type RefObject } from 'react';

export function TableScrollControls({ target }: { target: RefObject<HTMLDivElement | null> }) {
  const [canScroll, setCanScroll] = useState(false);
  useEffect(() => {
    const element = target.current;
    if (!element) return;
    const update = () => setCanScroll(element.scrollWidth > element.clientWidth + 1);
    const resize = new ResizeObserver(update);
    const observe = () => { resize.disconnect(); resize.observe(element); Array.from(element.children).forEach(child => resize.observe(child)); update(); };
    const mutations = new MutationObserver(observe);
    // ResizeObserver follows the table's size; rebind only when the table itself is replaced.
    mutations.observe(element, { childList: true });
    observe();
    return () => { resize.disconnect(); mutations.disconnect(); };
  }, [target]);
  if (!canScroll) return null;
  return <div className="ts-scroll-controls" aria-label="Прокрутка таблицы по горизонтали">
    <button type="button" aria-label="Прокрутить таблицу влево" onClick={() => target.current?.scrollBy({left:-320, behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'})}><ChevronLeft size={16} /></button>
    <button type="button" aria-label="Прокрутить таблицу вправо" onClick={() => target.current?.scrollBy({left:320, behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'})}><ChevronRight size={16} /></button>
  </div>;
}
