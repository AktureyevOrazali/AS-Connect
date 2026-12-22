import { useLayoutEffect, useRef, type RefObject } from 'react';

type Stage = { layer: HTMLElement; panel: HTMLElement; close: () => void };
const stages: Stage[] = [];
const focusSelector = 'button, input, select, textarea, a[href], summary, [tabindex], [contenteditable="true"]';
let rootWasInert = false;

function updateStages() {
  stages.forEach(({ layer, panel }, index) => {
    const active = index === stages.length - 1;
    layer.inert = !active;
    if (active) layer.removeAttribute('aria-hidden');
    else layer.setAttribute('aria-hidden', 'true');
    layer.dataset.stageActive = String(active);
    layer.toggleAttribute('data-stage-nested', index > 0);
    layer.style.setProperty('--stage-depth', String(index));
    if (active) panel.setAttribute('aria-modal', 'true');
    else panel.removeAttribute('aria-modal');
  });
}

function handleStageKey(event: KeyboardEvent) {
  const stage = stages.at(-1);
  if (!stage || event.defaultPrevented || event.isComposing) return;
  if (CSS.supports('selector(select:open)') && stage.layer.querySelector('select:open')) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    stage.close();
  }
  if (event.key !== 'Tab') return;
  const items = Array.from(stage.panel.querySelectorAll<HTMLElement>(focusSelector)).filter(item =>
    item.tabIndex >= 0 && !item.matches(':disabled') && !item.closest('[inert]') &&
    item.getClientRects().length && getComputedStyle(item).visibility === 'visible',
  );
  const current = document.activeElement;
  const edge = event.shiftKey ? items[0] : items.at(-1);
  if (!items.length || current === edge || current === stage.panel || !stage.panel.contains(current)) {
    event.preventDefault();
    (event.shiftKey ? items.at(-1) ?? stage.panel : items[0] ?? stage.panel).focus();
  }
}

function keepStageFocus(event: FocusEvent) {
  const stage = stages.at(-1);
  if (stage && event.target instanceof Node && !stage.layer.contains(event.target)) {
    stage.panel.focus({ preventScroll: true });
  }
}

export function useStageFocus(
  open: boolean,
  layerRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
  onClose: () => void,
  fallbackFocus?: () => HTMLElement | null | undefined,
) {
  const callbacks = useRef({ onClose, fallbackFocus });
  const returnTo = useRef<Element | null>(null);
  useLayoutEffect(() => { callbacks.current = { onClose, fallbackFocus }; }, [onClose, fallbackFocus]);

  useLayoutEffect(() => {
    const layer = layerRef.current;
    const panel = panelRef.current;
    if (!open || !layer || !panel) return;

    if (!layer.contains(document.activeElement)) returnTo.current = document.activeElement;
    const previous = returnTo.current;
    const root = document.getElementById('root');
    if (!stages.length) {
      rootWasInert = root?.inert ?? false;
      if (root) root.inert = true;
      window.addEventListener('keydown', handleStageKey);
      document.addEventListener('focusin', keepStageFocus);
    }
    const stage = { layer, panel, close: () => callbacks.current.onClose() };
    stages.push(stage);
    updateStages();
    panel.focus({ preventScroll: true });

    return () => {
      const wasActive = stages.at(-1) === stage;
      stages.splice(stages.indexOf(stage), 1);
      updateStages();
      const next = stages.at(-1);
      if (!next) {
        if (root) root.inert = rootWasInert;
        window.removeEventListener('keydown', handleStageKey);
        document.removeEventListener('focusin', keepStageFocus);
      }
      if (!wasActive) return;
      queueMicrotask(() => {
        if (stages.at(-1) !== next) return;
        const canRestore = previous instanceof HTMLElement && previous.isConnected &&
          (!next || next.layer.contains(previous)) && !previous.closest('[inert]') &&
          !previous.matches(':disabled') && previous.getClientRects().length;
        const target = canRestore ? previous : next?.panel ?? callbacks.current.fallbackFocus?.();
        target?.focus({ preventScroll: true });
      });
    };
  }, [open, layerRef, panelRef]);
}
