/** The canvas says what it can do in the current mode: scrolling in the story, dragging in free exploration. */
export function initCanvasLabel() {
  const c = document.querySelector<HTMLElement>('#c');
  if (!c) return;
  const sync = () => c.setAttribute('aria-label', document.documentElement.dataset.mode === 'explore'
    ? 'Interactive 3D Earth. Drag to rotate, scroll to zoom.'
    : 'The Earth in 3D. Scroll the page to move through the story.');
  new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode'] });
  sync();
}

const toMs = (v: string) => { const n = parseFloat(v); return v.trim().endsWith('ms') ? n : n * 1000; };

/** The longest CSS transition (duration + delay) on any element right now: measured, not assumed. */
export function maxTransitionMs(): number {
  let max = 0;
  for (const el of document.querySelectorAll<HTMLElement>('*')) {
    const cs = getComputedStyle(el), d = cs.transitionDuration.split(','), l = cs.transitionDelay.split(',');
    d.forEach((x, i) => { max = Math.max(max, toMs(x) + toMs(l[i % l.length] ?? '0s')); });
  }
  return Math.round(max * 100) / 100;
}
