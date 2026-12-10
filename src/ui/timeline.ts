import type { TimeStore } from '../app/time';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

/** The shared year control. Shows only years that at least one loaded dataset covers. */
export function initTimeline(time: TimeStore, min: number, max: number) {
  const slider = $<HTMLInputElement>('#timeline-slider'), label = $('#timeline-year');
  $('#timeline').hidden = false;
  slider.min = String(min); slider.max = String(max);
  $('#timeline-min').textContent = String(min); $('#timeline-max').textContent = String(max);
  time.set(Math.min(max, Math.max(min, time.year)));
  slider.addEventListener('input', () => time.set(Number(slider.value)));
  time.subscribe((y) => { slider.value = String(y); label.textContent = String(y); });
}
