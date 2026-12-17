import { loadAr6, scenarioReading, chartGeometry, featured, type Ar6Data } from '../data/ar6';
import type { ManifestLike } from '../data/manifest';
import type { TimeStore } from '../app/time';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const NS = 'http://www.w3.org/2000/svg';
const el = (tag: string, attrs: Record<string, string | number>) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); return e; };
// Distinct from the observed blue-to-red ramp; the names in the list carry the meaning too, so colour is never the only signal.
const COLOR: Record<string, string> = { ssp119: '#7fc8b2', ssp245: '#e6c75a', ssp585: '#e0654a' };

/** The IPCC AR6 scenarios as labelled projections, driven by the shared year. Returns the covered year range, or null if unavailable. */
export async function initScenarios(mf: ManifestLike, time: TimeStore): Promise<{ range: [number, number]; data: Ar6Data } | null> {
  const panel = $('#future'), state = $('#future-state'), body = $('#future-body');
  panel.hidden = false;
  const fail = (why: string) => { state.hidden = false; state.textContent = `Temporarily unavailable (${why}).`; return null; };
  if (!mf.datasets?.some((d) => d.id === 'ar6-scenarios')) return fail(mf.unavailable?.scenarios ?? 'not built');
  let data: Ar6Data;
  try { data = await loadAr6(); } catch (e) { return fail(e instanceof Error ? e.message : String(e)); }
  body.hidden = false;

  const W = 296, H = 112, g = chartGeometry(data, W, H), svg = $('#future-chart') as unknown as SVGSVGElement;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const groups = new Map<string, Element>(), bars = new Map<string, Element[]>();
  for (const t of g.ticks) svg.append(el('line', { x1: 0, x2: W, y1: g.y(t), y2: g.y(t), stroke: '#ffffff18', 'stroke-width': 1 }));
  for (const gr of g.groups) { const r = el('rect', { x: gr.x, y: 0, width: gr.w, height: H, fill: 'none', 'data-period': gr.period }); groups.set(gr.period, r); svg.append(r); }
  for (const m of g.marks) {
    const c = COLOR[m.scenario] ?? '#c3cace', line = el('line', { x1: m.x, x2: m.x, y1: m.yHigh, y2: m.yLow, stroke: c, 'stroke-width': 3, 'stroke-linecap': 'round' }), dot = el('circle', { cx: m.x, cy: m.yBest, r: 3.6, fill: '#000', stroke: c, 'stroke-width': 1.6 });
    svg.append(line, dot); bars.set(m.scenario, [...(bars.get(m.scenario) ?? []), line, dot]);
  }
  for (const t of [0, 2, 4, 6]) { const tx = el('text', { x: 2, y: g.y(t) - 2, fill: '#6b757c', 'font-size': 8 }); tx.textContent = `${t}°`; svg.append(tx); }
  data.periods.forEach((p, i) => { const tx = el('text', { x: g.groups[i].x + g.groups[i].w / 2, y: H - 1, fill: '#6b757c', 'font-size': 8, 'text-anchor': 'middle' }); tx.textContent = p.id.replace('-', '–'); svg.append(tx); });

  const pick = $('#future-pick'), rows = $('#future-rows');
  let selected = 'ssp245';
  for (const s of featured(data)) {
    const lab = document.createElement('label'), inp = document.createElement('input');
    inp.type = 'radio'; inp.name = 'scenario'; inp.value = s.id; inp.checked = s.id === selected;
    inp.addEventListener('change', () => { selected = s.id; render(time.year); });
    lab.append(inp, ` ${s.label}`); pick.append(lab);
  }
  const render = (year: number) => {
    const r = scenarioReading(data, year);
    panel.dataset.period = r.kind === 'projection' ? r.period.id : '';
    panel.dataset.scenario = selected;
    $('#future-kind').hidden = r.kind !== 'projection';
    $('#future-note').hidden = r.kind === 'projection';
    $('#future-period').textContent = r.kind === 'projection' ? `${r.period.from}–${r.period.to}` : String(year);
    groups.forEach((rect, id) => rect.setAttribute('fill', r.kind === 'projection' && r.period.id === id ? '#e08a2e26' : 'none'));
    bars.forEach((els, id) => els.forEach((e) => e.setAttribute('opacity', id === selected ? '1' : '0.4')));
    rows.replaceChildren();
    if (r.kind === 'projection') {
      for (const x of r.rows) {
        const li = document.createElement('li');
        li.dataset.scenario = x.id;
        if (x.id === selected) li.setAttribute('aria-current', 'true');
        const sw = document.createElement('i'); sw.style.background = COLOR[x.id] ?? '#c3cace';
        li.append(sw, `${x.label} · ${x.name}: +${x.range.best.toFixed(1)} °C (${x.range.low.toFixed(1)} to ${x.range.high.toFixed(1)})`);
        rows.append(li);
      }
    } else $('#future-note').textContent = r.reason;
  };
  time.subscribe(render);
  return { range: [data.periods[0].from, data.periods[data.periods.length - 1].to], data };
}
