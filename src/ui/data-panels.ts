import { TimeStore } from '../app/time';
import type { ManifestLike } from '../data/manifest';
import type { Co2Data } from '../data/co2';
import type { Gistemp } from '../data/gistemp';
import type { Ar6Data } from '../data/ar6';
import { initCo2 } from './co2-panel';
import { initTemperature } from './temperature-panel';
import { initScenarios } from './scenario-panel';
import { initSeriesPanel } from './series-panel';
import { foldable } from './panel-fold';
import type { SeriesData } from '../data/series';
import { initTimeline } from './timeline';

/** On narrow screens the panels live behind a "Data layers" button so the globe stays visible. */
function initPanelsToggle() {
  const btn = document.querySelector<HTMLButtonElement>('#panels-toggle'), panels = document.querySelector<HTMLElement>('#panels');
  if (!btn || !panels) return;
  btn.addEventListener('click', () => { const open = panels.classList.toggle('open'); btn.setAttribute('aria-expanded', String(open)); });
}

/** Year-by-year records: each becomes a panel, and a story chapter if (and only if) its data really loaded. */
export const SERIES_PANELS = [{ id: 'forest', title: 'World forest area · FAO' }, { id: 'ocean', title: 'Sea surface temperature · Met Office' }, { id: 'seaice', title: 'Arctic sea ice · NSIDC' }];

export interface DataPanels { time: TimeStore; co2: Co2Data | null; gistemp: Gistemp | null; ar6: Ar6Data | null; series: Record<string, SeriesData>; observedMax: number | null; yearRange: [number, number] | null }

/** Loads the data layers, then shows one shared timeline covering every year that at least one of them has. */
export async function initDataPanels(mf: ManifestLike, hooks: { onTemperatureFrame(f: Uint8Array | null): void }): Promise<DataPanels> {
  initPanelsToggle();
  const time = new TimeStore(new Date().getUTCFullYear() - 1);
  const [co2, temp, fut, ...ser] = await Promise.all([initCo2(mf, time), initTemperature(mf, time, { onFrame: hooks.onTemperatureFrame }), initScenarios(mf, time), ...SERIES_PANELS.map((c) => initSeriesPanel(c, mf, time))]);
  for (const [id, open] of [['temp', true], ['co2', false], ['future', false]] as const) { const a = document.getElementById(id); if (a) foldable(a, open); }
  const series: Record<string, SeriesData> = {};
  SERIES_PANELS.forEach((c, i) => { const s = ser[i]; if (s) series[c.id] = s.data; });
  const observed = [co2?.range, temp?.range, ...ser.map((s) => s?.range)].filter((r): r is [number, number] => !!r);
  const observedMax = observed.length ? Math.max(...observed.map((r) => r[1])) : null;
  const all = [...observed, ...(fut ? [fut.range] : [])];
  let yearRange: [number, number] | null = null;
  if (all.length) {
    const min = Math.min(...all.map((r) => r[0])), max = Math.max(...all.map((r) => r[1]));
    yearRange = [min, max];
    initTimeline(time, min, max, observedMax ?? min - 1);
  }
  return { time, co2: co2?.data ?? null, gistemp: temp?.data ?? null, ar6: fut?.data ?? null, series, observedMax, yearRange };
}
