import { loadSeries, seriesAt, seriesChart, fmt, type SeriesData } from '../data/series';
import type { ManifestLike } from '../data/manifest';
import type { TimeStore } from '../app/time';
import { foldable } from './panel-fold';

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag: string, attrs: Record<string, string | number>) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); return e; };

export interface SeriesCfg { id: string; title: string }

/** One year-by-year record (sea ice, forest area, ...) as a panel: chart, the value for the shared year, what it is and is not, and where it comes from. */
export async function initSeriesPanel(cfg: SeriesCfg, mf: ManifestLike, time: TimeStore): Promise<{ range: [number, number]; data: SeriesData } | null> {
  const panels = document.querySelector<HTMLElement>('#panels')!;
  const aside = document.createElement('aside');
  aside.id = `s-${cfg.id}`; aside.className = 'series'; aside.setAttribute('data-testid', `series-panel-${cfg.id}`); aside.setAttribute('aria-labelledby', `${aside.id}-title`);
  aside.innerHTML = `<h2 id="${aside.id}-title"></h2>
    <p class="s-state" data-testid="layer-unavailable" hidden></p>
    <div class="s-body" hidden>
      <svg class="s-chart" role="img" viewBox="0 0 296 84"></svg>
      <p class="s-read"><b class="s-year" data-testid="observation-date"></b> <span class="s-val"></span> <span class="s-kind" data-testid="kind-badge" data-kind="observed">OBSERVED</span></p>
      <p class="s-note" data-testid="coverage-note" hidden></p>
      <p class="s-units" data-testid="legend-units"></p>
      <p class="s-method"></p>
      <p><a class="s-src" data-testid="source-link" rel="noopener"></a></p>
    </div>`;
  aside.querySelector('h2')!.textContent = cfg.title;
  aside.querySelector('svg')!.setAttribute('aria-label', cfg.title);   // named from the start: the chart exists (hidden) even if the data never loads
  panels.insertBefore(aside, document.getElementById('future'));
  foldable(aside, false);
  const q = <T extends Element>(sel: string) => aside.querySelector<T>(sel)!;
  const fail = (why: string) => { const s = q<HTMLElement>('.s-state'); s.hidden = false; s.textContent = `Temporarily unavailable (${why}).`; return null; };
  if (!mf.datasets?.some((d) => d.id === `series-${cfg.id}`)) return fail(mf.unavailable?.[cfg.id] ?? 'not built');
  let data: SeriesData;
  try { data = await loadSeries(cfg.id); } catch (e) { return fail(e instanceof Error ? e.message : String(e)); }
  q<HTMLElement>('.s-body').hidden = false;

  const W = 296, H = 84, c = seriesChart(data, W, H), svg = q<SVGSVGElement>('.s-chart');
  svg.setAttribute('aria-label', `${data.label}, ${data.years[0]} to ${data.years[data.years.length - 1]}, in ${data.unit}`);
  svg.append(svgEl('path', { d: c.path, fill: 'none', stroke: '#c3cace', 'stroke-width': 1.4 }));
  const dot = svgEl('circle', { r: 3.6, fill: '#e08a2e' }); svg.append(dot);
  q('.s-units').textContent = `${data.label}, ${data.unit}${data.baseline ? `, anomaly against ${data.baseline}` : ''}`;
  q('.s-method').textContent = data.note;
  const a = q<HTMLAnchorElement>('.s-src'); a.href = data.source.url; a.textContent = data.source.name;

  const render = (year: number) => {
    const r = seriesAt(data, year);
    q('.s-year').textContent = String(year);
    q<HTMLElement>('.s-kind').hidden = r.kind !== 'observed';
    q<HTMLElement>('.s-note').hidden = r.kind === 'observed';
    if (r.kind === 'observed') {
      q('.s-val').textContent = `${fmt(data, r.value)} ${data.unit}${data.baseline ? ` vs ${data.baseline}` : ''}`;
      dot.setAttribute('cx', String(c.x(year))); dot.setAttribute('cy', String(c.y(r.value))); dot.removeAttribute('visibility');
    } else {
      q('.s-val').textContent = 'no measurement';
      q('.s-note').textContent = r.reason;
      dot.setAttribute('visibility', 'hidden');
    }
  };
  time.subscribe(render);
  return { range: [data.years[0], data.years[data.years.length - 1]], data };
}
