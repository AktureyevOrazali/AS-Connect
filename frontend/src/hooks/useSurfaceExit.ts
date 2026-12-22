import { useCallback, type RefObject } from 'react';

type Surface = 'dialog' | 'popup' | 'tour';
const ease = 'cubic-bezier(.4, 0, .3, 1)';

function animateExit(source: HTMLElement, kind: Surface) {
  const parent = source.parentElement;
  if (!parent || !source.isConnected || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const style = getComputedStyle(source);
  if (style.visibility === 'hidden' || Number(style.opacity) === 0) return;

  const snapshot = source.cloneNode(true) as HTMLElement;
  snapshot.dataset.exitSurface = kind;
  snapshot.removeAttribute('data-stage-active');
  snapshot.inert = true;
  snapshot.setAttribute('aria-hidden', 'true');
  snapshot.removeAttribute('id');
  snapshot.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'));
  const originals = [source, ...source.querySelectorAll<HTMLElement>('*')];
  const copies = [snapshot, ...snapshot.querySelectorAll<HTMLElement>('*')];
  const scrollPositions = originals.flatMap((element, index) => element.scrollTop || element.scrollLeft
    ? [{ element: copies[index], top: element.scrollTop, left: element.scrollLeft }] : []);
  snapshot.querySelectorAll<HTMLInputElement>('input[type="password"]').forEach(input => { input.value = ''; input.removeAttribute('value'); });
  snapshot.querySelectorAll('iframe, video, audio, [data-exit-surface]').forEach(element => element.remove());
  const panel = kind === 'dialog' ? source.querySelector<HTMLElement>(':scope > .ui-dialog') : null;
  const panelStyle = panel ? getComputedStyle(panel) : null;
  const scale = panelStyle?.scale ?? style.scale;
  const translate = panelStyle?.translate ?? style.translate;
  const opacity = style.opacity;
  const depth = Number(source.style.getPropertyValue('--stage-depth')) || 0;
  const zIndex = style.zIndex;
  if (kind === 'dialog') snapshot.style.setProperty('--stage-exit-shade-opacity', getComputedStyle(source, '::before').opacity);

  queueMicrotask(() => {
    // Strict Mode can detach a ref while leaving its element mounted.
    if (source.isConnected || !parent.isConnected) return;
    const replacement = kind === 'popup'
      ? parent.querySelector(':scope > .anchored-popup:not([data-exit-surface])')
      : parent.querySelector<HTMLElement>(':scope > .stage-focus[data-stage-active="true"]');
    if (replacement instanceof HTMLElement && (kind === 'popup' || Number(replacement.style.getPropertyValue('--stage-depth')) >= depth)) return;

    snapshot.style.zIndex = zIndex;
    parent.append(snapshot);
    scrollPositions.forEach(({ element, top, left }) => element?.scrollTo({ top, left, behavior: 'instant' }));
    const duration = kind === 'popup' ? 150 : 180;
    const fade = snapshot.animate([{ opacity }, { opacity: 0 }], { duration, easing: ease, fill: 'forwards' });
    if (kind === 'popup') snapshot.animate([{ scale }, { scale: '.965' }], { duration, easing: ease });
    if (kind === 'dialog') snapshot.querySelector(':scope > .ui-dialog')?.animate(
      [{ scale, translate }, { scale: '.985', translate: '0 5px' }], { duration, easing: ease },
    );
    void fade.finished.then(() => snapshot.remove(), () => snapshot.remove());
  });
}

export function useSurfaceExit<ElementType extends HTMLElement>(ref: RefObject<ElementType | null>, kind: Surface) {
  return useCallback((element: ElementType | null) => {
    ref.current = element;
    if (!element) return;
    const selector = kind === 'popup' ? ':scope > [data-exit-surface="popup"]' : ':scope > .stage-focus[data-exit-surface]';
    element.parentElement?.querySelectorAll(selector).forEach(snapshot => snapshot.remove());
    return () => {
      animateExit(element, kind);
      ref.current = null;
    };
  }, [ref, kind]);
}
