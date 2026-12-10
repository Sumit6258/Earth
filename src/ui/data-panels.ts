import { TimeStore } from '../app/time';
import type { ManifestLike } from '../data/manifest';
import { initCo2 } from './co2-panel';
import { initTemperature } from './temperature-panel';
import { initTimeline } from './timeline';

/** On narrow screens the panels live behind a "Data layers" button so the globe stays visible. */
function initPanelsToggle() {
  const btn = document.querySelector<HTMLButtonElement>('#panels-toggle'), panels = document.querySelector<HTMLElement>('#panels');
  if (!btn || !panels) return;
  btn.addEventListener('click', () => { const open = panels.classList.toggle('open'); btn.setAttribute('aria-expanded', String(open)); });
}

/** Loads the data layers, then shows one shared timeline covering the years that at least one of them has. */
export async function initDataPanels(mf: ManifestLike, hooks: { onTemperatureFrame(f: Uint8Array | null): void }) {
  initPanelsToggle();
  const time = new TimeStore(new Date().getUTCFullYear() - 1);
  const ranges = (await Promise.all([initCo2(mf, time), initTemperature(mf, time, { onFrame: hooks.onTemperatureFrame })])).filter((r): r is [number, number] => r !== null);
  if (ranges.length) initTimeline(time, Math.min(...ranges.map((r) => r[0])), Math.max(...ranges.map((r) => r[1])));
  return time;
}
