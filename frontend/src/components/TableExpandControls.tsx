import { ActionButton } from './ActionButton';
import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { Maximize2, Minimize2 } from '../icons';
import './TableExpandControls.css';

interface ExpandableView {
  element: HTMLElement;
  root: HTMLElement;
  host: HTMLSpanElement;
  label: string;
}
interface ExpandedView extends ExpandableView { trigger: HTMLButtonElement }

const toolsSelector = '[data-table-tools], .card-head, .table-toolbar, .toolbar, .filter-bar, .page-head, .vc-toolbar, .live-skud-toolbar, .attendance-filter-bar, .attendance-detail-head, h4';

function findTools(element: HTMLElement, root: HTMLElement): HTMLElement | null {
  for (let node: HTMLElement | null = element; node && node !== root; node = node.parentElement) {
    for (let sibling = node.previousElementSibling; sibling; sibling = sibling.previousElementSibling) {
      // A preceding table owns its own controls; never borrow its toolbar.
      if (sibling.querySelector('table')) continue;
      if (sibling.matches(toolsSelector)) return sibling as HTMLElement;
    }
  }
  return root.querySelector<HTMLElement>('.ui-dialog-head, .section-page-content .page-head, .section-page-content h2');
}

function updateTools(tools: HTMLElement) {
  const hosts = tools.querySelectorAll<HTMLElement>(':scope > .table-expand-host');
  tools.classList.toggle('table-tools-inline', hosts.length > 0);
  if (!hosts.length) { tools.style.removeProperty('--table-expand-count'); return; }
  tools.style.setProperty('--table-expand-count', String(hosts.length));
  hosts.forEach((host, index) => host.style.setProperty('--table-expand-index', String(index)));
}

function removeHost(host: HTMLElement) {
  const tools = host.parentElement;
  host.remove();
  if (tools?.classList.contains('table-tools-inline')) updateTools(tools);
}

// Enhance existing table scroll regions without moving or remounting React
// content. The same inputs, refs, filters and row state stay mounted in both modes.
export function TableExpandControls() {
  const { pathname } = useLocation();
  const [views, setViews] = useState<ExpandableView[]>([]);
  const [expanded, setExpanded] = useState<ExpandedView | null>(null);
  const active = useRef(expanded);
  const closeButton = useRef<HTMLButtonElement>(null);
  active.current = expanded;

  useLayoutEffect(() => {
    setExpanded(null);
    const registry = new Map<HTMLElement, ExpandableView>();
    let frame = 0;
    const discover = () => {
      frame = 0;
      const candidates = new Set<HTMLElement>();
      for (const table of document.querySelectorAll<HTMLTableElement>('.section-page-content table, .ui-dialog table')) {
        if (table.parentElement?.closest('table')) continue;
        const region = table.closest<HTMLElement>('.table-wrap, .ts-grid-scroll, .attendance-table-wrap, .reports-table-scroll, [role="region"]');
        const element = region || table.parentElement;
        if (element) candidates.add(element);
      }
      let changed = false;
      for (const view of registry.values()) {
        const hidden = Boolean(view.element.closest('[hidden]'));
        if (view.host.hidden !== hidden) view.host.hidden = hidden;
      }
      for (const [element, view] of registry) {
        if (candidates.has(element) && view.host.isConnected) continue;
        removeHost(view.host);
        registry.delete(element);
        changed = true;
      }
      for (const element of candidates) {
        if (registry.has(element)) continue;
        const root = element.closest<HTMLElement>('.ui-dialog, .portal-app');
        if (!root) continue;
        const workspace = element.closest<HTMLElement>('[data-table-workspace]');
        const label = element.querySelector('caption')?.textContent?.trim() || workspace?.dataset.tableWorkspace
          || element.closest('section, article, .card')?.querySelector('h2,h3,h4')?.textContent?.trim()
          || root.querySelector('h2,h3')?.textContent?.trim() || 'Таблица';
        const host = document.createElement('span');
        host.className = 'table-expand-host';
        host.hidden = Boolean(element.closest('[hidden]'));
        const workspaceTools = workspace?.querySelector<HTMLElement>('[data-table-tools]');
        const tools = workspaceTools || findTools(element, root);
        if (tools) {
          tools.append(host);
          if (!workspaceTools) updateTools(tools);
        } else element.before(host);
        registry.set(element, { element, root, host, label });
        changed = true;
      }
      if (active.current && !active.current.element.isConnected) setExpanded(null);
      if (changed) setViews([...registry.values()]);
    };
    const observer = new MutationObserver(records => {
      if (records.every(record => record.target instanceof Element && record.target.closest('.scrollbar-layer, .table-expand-host, .table-expanded-bar'))) return;
      if (!frame) frame = requestAnimationFrame(discover);
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    discover();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      registry.forEach(view => removeHost(view.host));
    };
  }, [pathname]);

  useLayoutEffect(() => {
    if (!expanded) return;
    const {element, root, trigger} = expanded;
    const path: HTMLElement[] = [];
    for (let node = element.parentElement; node; node = node.parentElement) {
      path.push(node);
      if (node === root) break;
    }
    const scrollers = new Set<HTMLElement>([element, ...path, ...element.querySelectorAll<HTMLElement>('.table-wrap, .ts-grid-scroll, .attendance-table-wrap, .ts-detail-scroll, [role="region"]')]);
    const positions = [...scrollers].map(node => ({node, top:node.scrollTop, left:node.scrollLeft}));
    const previousTabIndex = element.getAttribute('tabindex');
    if (previousTabIndex === null) element.tabIndex = 0;
    const windowPosition = {top:window.scrollY, left:window.scrollX};
    path.forEach(node => node.classList.add('table-focus-path'));
    root.classList.add('table-focus-root');
    element.classList.add('table-focus-target');
    document.body.classList.add('table-focus-open');
    closeButton.current?.focus({preventScroll:true});

    const handleKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      // A row action may open a normal dialog on top of the expanded table.
      const dialogs = [...document.querySelectorAll<HTMLElement>('.ui-dialog')].filter(dialog => dialog.getClientRects().length);
      if (dialogs.some(dialog => dialog !== root && !root.contains(dialog))) return;
      if (document.querySelector('select:open')) return;
      if (event.key === 'Escape') {
        event.preventDefault(); event.stopPropagation(); setExpanded(null);
      }
      if (event.key === 'Tab') {
        const items = [...root.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex="0"]')]
          .filter(node => node.getClientRects().length && !node.hasAttribute('disabled'));
        const first = items[0], last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); event.stopPropagation(); last?.focus(); }
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); event.stopPropagation(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', handleKey, true);
    return () => {
      document.removeEventListener('keydown', handleKey, true);
      path.forEach(node => node.classList.remove('table-focus-path'));
      root.classList.remove('table-focus-root');
      element.classList.remove('table-focus-target');
      if (previousTabIndex === null) element.removeAttribute('tabindex');
      document.body.classList.remove('table-focus-open');
      positions.forEach(({node,top,left}) => { if (node.isConnected) node.scrollTo({top,left,behavior:'instant'}); });
      window.scrollTo({...windowPosition,behavior:'instant'});
      if (trigger.isConnected) trigger.focus({preventScroll:true});
    };
  }, [expanded]);

  return <>
    {views.map(view => createPortal(<ActionButton type="button" className="btn btn-light table-expand-button"
      aria-label={`Развернуть: ${view.label}`} aria-expanded={expanded?.element === view.element}
      onClick={event => setExpanded({...view,trigger:event.currentTarget})}>
      <Maximize2 size={16} /><span>Развернуть таблицу</span>
    </ActionButton>, view.host))}
    {expanded && createPortal(<div className="table-expanded-bar" role="region" aria-label="Полноэкранный просмотр">
      <strong>{expanded.label}</strong><span className="table-expanded-hint">Esc — вернуться</span>
      <ActionButton ref={closeButton} type="button" className="btn btn-light" onClick={() => setExpanded(null)} aria-label="Вернуться к обычному виду">
        <Minimize2 size={17} /><span>Обычный вид</span>
      </ActionButton>
    </div>, expanded.root)}
  </>;
}
