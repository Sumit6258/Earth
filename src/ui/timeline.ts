import type { TimeStore } from '../app/time';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

/**
 * The shared year control. observedMax is the last year with measurements: past it the timeline switches to its
 * projection look (orange, with an "observed | projected" tick) and says so in words.
 */
export function initTimeline(time: TimeStore, min: number, max: number, observedMax: number = max) {
  const slider = $<HTMLInputElement>('#timeline-slider'), label = $('#timeline-year'), bar = $('#timeline'), cap = $('#timeline-caption'), split = $('#timeline-split');
  bar.hidden = false;
  slider.min = String(min); slider.max = String(max);
  $('#timeline-min').textContent = String(min); $('#timeline-max').textContent = String(max);
  const hasProjection = max > observedMax;
  if (hasProjection) { split.hidden = false; split.style.left = `${(((observedMax - min) / (max - min)) * 100).toFixed(2)}%`; }
  time.set(Math.min(max, Math.max(min, time.year)));
  slider.addEventListener('input', () => time.set(Number(slider.value)));
  time.subscribe((y) => {
    slider.value = String(y); label.textContent = String(y);
    const projected = hasProjection && y > observedMax;
    bar.dataset.kind = projected ? 'projection' : 'observed';
    cap.textContent = !hasProjection ? 'Observations only. Nothing on this timeline is a projection.'
      : projected ? 'Projection: IPCC AR6 scenario ranges, not observations. Not a forecast.'
      : `Observed record. Past ${observedMax}, the timeline shows IPCC scenario projections.`;
  });
}
