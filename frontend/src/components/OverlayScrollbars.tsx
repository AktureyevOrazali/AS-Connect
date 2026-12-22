import { useEffect, useState } from 'react';
import './OverlayScrollbars.css';

// Keep native scrolling (including sticky cells and touch gestures), but paint
// the controls in a separate layer so they never take space from the content.
export function OverlayScrollbars() {
  const [enabled, setEnabled] = useState(() => window.matchMedia('(min-width: 761px) and (pointer: fine)').matches);
  useEffect(() => {
    const media = window.matchMedia('(min-width: 761px) and (pointer: fine)');
    const update = () => setEnabled(media.matches);
    media.addEventListener('change', update);
    update();
    return () => media.removeEventListener('change', update);
  }, []);
  return enabled ? <DesktopOverlayScrollbars /> : null;
}

function DesktopOverlayScrollbars() {
  useEffect(() => {
    const layer = document.createElement('div');
    layer.className = 'scrollbar-layer';
    document.body.append(layer);
    document.documentElement.classList.add('overlay-scrollbars');
    const entries = new Map<HTMLElement, HTMLDivElement[]>();
    const root = document.scrollingElement as HTMLElement;
    let frame = 0;
    let timer = 0;
    let nextId = 0;
    let fullScan = true;
    const addedTrees = new Set<HTMLElement>();
    const changedElements = new Set<HTMLElement>();
    // The portal is also served over plain HTTP on the local network, where
    // crypto.randomUUID() is unavailable outside a secure context.
    const idPrefix = `scroll-region-${Date.now()}-${Math.random().toString(36).slice(2)}`;

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const resize = new ResizeObserver(schedule);

    function makeRail(element: HTMLElement, horizontal: boolean) {
      const rail = document.createElement('div');
      rail.className = `overlay-scrollbar ${horizontal ? 'horizontal' : 'vertical'}`;
      rail.tabIndex = 0;
      rail.setAttribute('role', 'scrollbar');
      rail.setAttribute('aria-label', horizontal ? 'Прокрутка по горизонтали' : 'Прокрутка по вертикали');
      rail.setAttribute('aria-orientation', horizontal ? 'horizontal' : 'vertical');
      rail.setAttribute('aria-valuemin', '0');
      if (!element.id) element.id = `${idPrefix}-${++nextId}`;
      rail.setAttribute('aria-controls', element.id);
      const thumb = document.createElement('div');
      thumb.className = 'overlay-scrollbar-thumb';
      rail.append(thumb);
      layer.append(rail);
      const position = () => horizontal ? element.scrollLeft : element.scrollTop;
      const maximum = () => horizontal ? element.scrollWidth - element.clientWidth : element.scrollHeight - element.clientHeight;
      const setPosition = (value: number) => {
        element.scrollTo({ [horizontal ? 'left' : 'top']: value, behavior: 'instant' });
        schedule();
      };
      let drag: { pointer: number; start: number; scroll: number } | null = null;
      rail.addEventListener('pointerdown', event => {
        if (event.button !== 0) return;
        event.preventDefault();
        const rect = rail.getBoundingClientRect();
        const coordinate = horizontal ? event.clientX : event.clientY;
        const thumbSize = horizontal ? thumb.offsetWidth : thumb.offsetHeight;
        const travel = (horizontal ? rect.width : rect.height) - thumbSize;
        if (event.target !== thumb && travel > 0) {
          setPosition((coordinate - (horizontal ? rect.left : rect.top) - thumbSize / 2) / travel * maximum());
        }
        drag = { pointer: event.pointerId, start: coordinate, scroll: position() };
        rail.setPointerCapture(event.pointerId);
        rail.classList.add('dragging');
      });
      rail.addEventListener('pointermove', event => {
        if (!drag) return;
        const travel = horizontal ? rail.clientWidth - thumb.offsetWidth : rail.clientHeight - thumb.offsetHeight;
        if (travel > 0) setPosition(drag.scroll + ((horizontal ? event.clientX : event.clientY) - drag.start) / travel * maximum());
      });
      rail.addEventListener('lostpointercapture', () => { drag = null; rail.classList.remove('dragging'); });
      rail.addEventListener('pointerup', event => { if (rail.hasPointerCapture(event.pointerId)) rail.releasePointerCapture(event.pointerId); });
      rail.addEventListener('keydown', event => {
        const page = horizontal ? element.clientWidth : element.clientHeight;
        const next: Record<string, number> = { Home: 0, End: maximum(), PageUp: position() - page, PageDown: position() + page };
        next[horizontal ? 'ArrowLeft' : 'ArrowUp'] = position() - 40;
        next[horizontal ? 'ArrowRight' : 'ArrowDown'] = position() + 40;
        if (event.key in next) { event.preventDefault(); setPosition(next[event.key]); }
      });
      rail.addEventListener('wheel', event => {
        event.preventDefault();
        const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element.clientHeight : 1;
        element.scrollBy({ left: (horizontal ? event.deltaX || event.deltaY : event.deltaX) * unit, top: horizontal ? 0 : event.deltaY * unit, behavior: 'instant' });
      }, { passive: false });
      return rail;
    }

    function update() {
      frame = 0;
      for (const [element, rails] of entries) {
        const isRoot = element === root;
        const visible = element.isConnected && !element.closest('[inert], [data-scrollbar="hidden"]') && (isRoot || element.checkVisibility());
        const rect = isRoot ? { left: 0, top: 0, right: innerWidth, bottom: innerHeight } : element.getBoundingClientRect();
        let left = Math.max(0, rect.left + (isRoot ? 0 : element.clientLeft));
        let top = Math.max(0, rect.top + (isRoot ? 0 : element.clientTop));
        let right = Math.min(innerWidth, rect.right - (isRoot ? 0 : element.clientLeft));
        let bottom = Math.min(innerHeight, rect.bottom - (isRoot ? 0 : element.clientTop));
        // Nested scroll regions must not paint outside a clipped panel/dialog.
        for (let parent = element.parentElement; !isRoot && parent; parent = parent.parentElement) {
          const style = getComputedStyle(parent);
          const bounds = parent.getBoundingClientRect();
          if (/(auto|scroll|hidden|clip)/.test(style.overflowX)) { left = Math.max(left, bounds.left); right = Math.min(right, bounds.right); }
          if (/(auto|scroll|hidden|clip)/.test(style.overflowY)) { top = Math.max(top, bounds.top); bottom = Math.min(bottom, bounds.bottom); }
        }
        const style = getComputedStyle(isRoot ? document.body : element);
        const axes = [!isRoot && /(auto|scroll)/.test(style.overflowX) && element.scrollWidth > element.clientWidth + 1,
          (isRoot ? !/(hidden|clip)/.test(style.overflowY) : /(auto|scroll)/.test(style.overflowY)) && element.scrollHeight > element.clientHeight + 1];
        rails.forEach((rail, axis) => {
          rail.hidden = !visible || !axes[axis] || right - left < 32 || bottom - top < 32;
          if (rail.hidden) return;
          const horizontal = axis === 0;
          const length = (horizontal ? right - left : bottom - top) - 4 - (axes[1 - axis] ? 10 : 0);
          const client = horizontal ? element.clientWidth : element.clientHeight;
          const total = horizontal ? element.scrollWidth : element.scrollHeight;
          const position = horizontal ? element.scrollLeft : element.scrollTop;
          const size = Math.min(length, Math.max(28, length * client / total));
          Object.assign(rail.style, { left: `${horizontal ? left + 2 : right - 10}px`, top: `${horizontal ? bottom - 10 : top + 2}px`, width: `${horizontal ? length : 8}px`, height: `${horizontal ? 8 : length}px` });
          Object.assign((rail.firstElementChild as HTMLElement).style, { width: horizontal ? `${size}px` : '100%', height: horizontal ? '100%' : `${size}px`, transform: `translate${horizontal ? 'X' : 'Y'}(${Math.max(0, position) / (total - client) * (length - size)}px)` });
          rail.setAttribute('aria-valuemax', String(total - client));
          rail.setAttribute('aria-valuenow', String(Math.round(position)));
        });
      }
    }

    function discover() {
      const candidates = fullScan ? new Set([root]) : new Set(entries.keys());
      const inspect = new Set<HTMLElement>();
      if (fullScan) document.body.querySelectorAll<HTMLElement>('*').forEach(element => inspect.add(element));
      else {
        changedElements.forEach(element => inspect.add(element));
        for (const tree of addedTrees) {
          let nested = false;
          for (let parent = tree.parentElement; parent; parent = parent.parentElement) {
            if (addedTrees.has(parent)) { nested = true; break; }
          }
          if (nested) continue;
          inspect.add(tree);
          tree.querySelectorAll<HTMLElement>('*').forEach(element => inspect.add(element));
        }
      }
      fullScan = false; addedTrees.clear(); changedElements.clear();
      for (const element of inspect) {
        if (layer.contains(element) || !element.isConnected) continue;
        const style = getComputedStyle(element);
        if (/(auto|scroll)/.test(style.overflowX + style.overflowY)) candidates.add(element);
        else if (element !== root) candidates.delete(element);
      }
      for (const [element, rails] of entries) {
        if (!candidates.has(element) || !element.isConnected) { rails.forEach(rail => rail.remove()); resize.unobserve(element); entries.delete(element); candidates.delete(element); }
      }
      for (const element of candidates) {
        if (entries.has(element)) continue;
        entries.set(element, [makeRail(element, true), makeRail(element, false)]);
        resize.observe(element);
      }
      schedule();
    }
    const queueDiscovery = () => {
      clearTimeout(timer);
      timer = window.setTimeout(discover, 80);
    };
    const discoverAll = () => { fullScan = true; queueDiscovery(); };
    const mutations = new MutationObserver(records => {
      let changed = false;
      for (const record of records) {
        if (layer.contains(record.target)) continue;
        changed = true;
        if (record.type === 'attributes' && record.target instanceof HTMLElement) changedElements.add(record.target);
        for (const node of record.addedNodes) if (node instanceof HTMLElement) addedTrees.add(node);
      }
      if (changed) queueDiscovery();
    });
    mutations.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'inert', 'data-scrollbar'] });
    resize.observe(document.body);
    document.addEventListener('scroll', schedule, true);
    window.addEventListener('resize', discoverAll);
    document.addEventListener('load', schedule, true);
    document.fonts.ready.then(() => { if (layer.isConnected) schedule(); });
    discover();
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      mutations.disconnect();
      resize.disconnect();
      document.removeEventListener('scroll', schedule, true);
      window.removeEventListener('resize', discoverAll);
      document.removeEventListener('load', schedule, true);
      document.documentElement.classList.remove('overlay-scrollbars');
      layer.remove();
    };
  }, []);
  return null;
}
