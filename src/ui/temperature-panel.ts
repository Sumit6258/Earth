import { loadGistemp, frameFor, hasMap, temperatureAtYear, type Gistemp } from '../data/gistemp';
import { rampCss, RAMP_RANGE } from '../data/ramp';
import type { ManifestLike } from '../data/manifest';
import type { TimeStore } from '../app/time';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
export interface TemperatureHooks { onFrame(frame: Uint8Array | null): void }

/** NASA GISTEMP as a map on the globe, driven by the shared year. Returns the covered year range, or null if unavailable. */
export async function initTemperature(mf: ManifestLike, time: TimeStore, hooks: TemperatureHooks): Promise<{ range: [number, number]; data: Gistemp } | null> {
  const panel = $('#temp'), state = $('#temp-state'), body = $('#temp-body');
  panel.hidden = false;
  const fail = (why: string) => { state.hidden = false; state.textContent = `Temporarily unavailable (${why}).`; return null; };
  if (!mf.datasets?.some((d) => d.id === 'gistemp-annual')) return fail(mf.unavailable?.temperature ?? 'not built');
  let g: Gistemp;
  try { g = await loadGistemp(); } catch (e) { return fail(e instanceof Error ? e.message : String(e)); }
  body.hidden = false;
  const map = hasMap(g);
  panel.dataset.map = map ? 'yes' : 'no';
  const box = $<HTMLInputElement>('#temp-on');
  if (map) {
    $('#temp-ramp').style.background = rampCss();
    $('#temp-min').textContent = `−${RAMP_RANGE}`; $('#temp-max').textContent = `+${RAMP_RANGE} °C`;
  } else {
    // honest degradation: the numbers are NASA's published table, there is simply no map to draw
    box.closest('label')!.hidden = true; $('#temp-ramp').hidden = true; $('#temp-ticks').hidden = true;
    $('#temp-legend-units').textContent = 'annual global mean temperature anomaly vs 1951–1980, °C (NASA Land-Ocean Temperature Index)';
    const gn = $('#temp-gridnote'); gn.hidden = false; gn.textContent = g.meta.gridNote || 'The map is unavailable.';
  }
  const ys = g.meta.years;
  const render = (year: number) => {
    const r = temperatureAtYear(g, year);
    $('#temp-yr').textContent = String(year);
    $('#temp-kind').hidden = r.kind !== 'observed';
    $('#temp-note').hidden = r.kind === 'observed';
    let frame: Uint8Array | null = null;
    if (r.kind === 'observed') {
      frame = frameFor(g, year);
      const m = r.globalMean;
      $('#temp-val').textContent = m === null ? 'global mean not available' : `global mean ${m >= 0 ? '+' : '−'}${Math.abs(m).toFixed(2)} °C`;
    } else {
      $('#temp-val').textContent = 'no analysis';
      $('#temp-note').textContent = r.reason;
    }
    // Observable state for tests: what was last handed to the globe.
    const send = box.checked ? frame : null;
    panel.dataset.frameYear = send ? String(year) : '';
    panel.dataset.frameCells = send ? String(send.reduce((n, v) => n + (v ? 1 : 0), 0)) : '0';
    hooks.onFrame(send);
  };
  time.subscribe(render);
  box.addEventListener('change', () => render(time.year));
  return { range: [ys[0], ys[ys.length - 1]], data: g };
}
