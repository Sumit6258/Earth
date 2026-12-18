import { TimeStore } from '../app/time';
import type { ManifestLike } from '../data/manifest';
import type { Co2Data } from '../data/co2';
import type { Gistemp } from '../data/gistemp';
import type { Ar6Data } from '../data/ar6';
import { initCo2 } from './co2-panel';
import { initTemperature } from './temperature-panel';
import { initScenarios } from './scenario-panel';
import { initTimeline } from './timeline';

/** On narrow screens the panels live behind a "Data layers" button so the globe stays visible. */
function initPanelsToggle() {
  const btn = document.querySelector<HTMLButtonElement>('#panels-toggle'), panels = document.querySelector<HTMLElement>('#panels');
  if (!btn || !panels) return;
  btn.addEventListener('click', () => { const open = panels.classList.toggle('open'); btn.setAttribute('aria-expanded', String(open)); });
}

export interface DataPanels { time: TimeStore; co2: Co2Data | null; gistemp: Gistemp | null; ar6: Ar6Data | null; observedMax: number | null; yearRange: [number, number] | null }

/** Loads the data layers, then shows one shared timeline covering every year that at least one of them has. */
export async function initDataPanels(mf: ManifestLike, hooks: { onTemperatureFrame(f: Uint8Array | null): void }): Promise<DataPanels> {
  initPanelsToggle();
  const time = new TimeStore(new Date().getUTCFullYear() - 1);
  const [co2, temp, fut] = await Promise.all([initCo2(mf, time), initTemperature(mf, time, { onFrame: hooks.onTemperatureFrame }), initScenarios(mf, time)]);
  const observed = [co2?.range, temp?.range].filter((r): r is [number, number] => !!r);
  const observedMax = observed.length ? Math.max(...observed.map((r) => r[1])) : null;
  const all = [...observed, ...(fut ? [fut.range] : [])];
  let yearRange: [number, number] | null = null;
  if (all.length) {
    const min = Math.min(...all.map((r) => r[0])), max = Math.max(...all.map((r) => r[1]));
    yearRange = [min, max];
    initTimeline(time, min, max, observedMax ?? min - 1);
  }
  return { time, co2: co2?.data ?? null, gistemp: temp?.data ?? null, ar6: fut?.data ?? null, observedMax, yearRange };
}
