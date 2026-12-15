import { TimeStore } from '../app/time';
import type { ManifestLike } from '../data/manifest';
import type { Co2Data } from '../data/co2';
import type { Gistemp } from '../data/gistemp';
import { initCo2 } from './co2-panel';
import { initTemperature } from './temperature-panel';
import { initTimeline } from './timeline';

/** On narrow screens the panels live behind a "Data layers" button so the globe stays visible. */
function initPanelsToggle() {
  const btn = document.querySelector<HTMLButtonElement>('#panels-toggle'), panels = document.querySelector<HTMLElement>('#panels');
  if (!btn || !panels) return;
  btn.addEventListener('click', () => { const open = panels.classList.toggle('open'); btn.setAttribute('aria-expanded', String(open)); });
}

export interface DataPanels { time: TimeStore; co2: Co2Data | null; gistemp: Gistemp | null; ranges: { co2: [number, number] | null; temperature: [number, number] | null } }

/** Loads the data layers, then shows one shared timeline covering the years that at least one of them has. */
export async function initDataPanels(mf: ManifestLike, hooks: { onTemperatureFrame(f: Uint8Array | null): void }): Promise<DataPanels> {
  initPanelsToggle();
  const time = new TimeStore(new Date().getUTCFullYear() - 1);
  const [co2, temp] = await Promise.all([initCo2(mf, time), initTemperature(mf, time, { onFrame: hooks.onTemperatureFrame })]);
  const ranges = [co2?.range, temp?.range].filter((r): r is [number, number] => !!r);
  if (ranges.length) initTimeline(time, Math.min(...ranges.map((r) => r[0])), Math.max(...ranges.map((r) => r[1])));
  return { time, co2: co2?.data ?? null, gistemp: temp?.data ?? null, ranges: { co2: co2?.range ?? null, temperature: temp?.range ?? null } };
}
