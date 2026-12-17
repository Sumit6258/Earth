export type PeriodId = '2021-2040' | '2041-2060' | '2081-2100';
export interface Range { best: number; low: number; high: number }
export interface Ar6Scenario { id: string; label: string; name: string; featured: boolean; temperature: Record<PeriodId, Range>; seaLevel2100: { low: number; high: number } | null }
export interface Ar6Period { id: PeriodId; label: string; from: number; to: number }
export interface Ar6Data {
  baseline: string; seaLevelBaseline: string; periods: Ar6Period[]; scenarios: Ar6Scenario[]; notes: string[]; retrievedAt: string;
  source: { name: string; url: string; citation: string; license: string };
}
export type ScenarioReading = { kind: 'projection'; period: Ar6Period; rows: { id: string; label: string; name: string; range: Range }[] } | { kind: 'none'; reason: string };

export async function loadAr6(): Promise<Ar6Data> {
  const r = await fetch('data/ar6-scenarios.json');
  if (!r.ok) throw new Error(`scenario data HTTP ${r.status}`);
  const d = (await r.json()) as Ar6Data;
  if (!d.scenarios?.length || !d.periods?.length) throw new Error('the scenario data is incomplete');
  return d;
}

const signed = (v: number) => `+${v.toFixed(1)}`;
export const featured = (d: Ar6Data) => d.scenarios.filter((s) => s.featured);
export const periodOf = (d: Ar6Data, year: number) => d.periods.find((p) => year >= p.from && year <= p.to) ?? null;

/** What the IPCC summary table says about a year: the 20-year period that contains it, or an honest reason it says nothing. */
export function scenarioReading(d: Ar6Data, year: number): ScenarioReading {
  const p = periodOf(d, year);
  if (p) return { kind: 'projection', period: p, rows: featured(d).map((s) => ({ id: s.id, label: s.label, name: s.name, range: s.temperature[p.id] })) };
  const first = d.periods[0], last = d.periods[d.periods.length - 1];
  if (year < first.from) return { kind: 'none', reason: `The IPCC summary table starts with ${first.from}–${first.to}. Move the year forward.` };
  if (year > last.to) return { kind: 'none', reason: `The IPCC scenarios end in ${last.to}.` };
  const prev = [...d.periods].reverse().find((x) => x.to < year)!, next = d.periods.find((x) => x.from > year)!;
  return { kind: 'none', reason: `The summary table gives ${prev.from}–${prev.to} and ${next.from}–${next.to}, with no value for ${prev.to + 1}–${next.from - 1}.` };
}

/** The story's sentence for a year, built only from the table. */
export function futureLine(d: Ar6Data, year: number): string {
  const r = scenarioReading(d, year);
  if (r.kind === 'none') return `${year}: ${r.reason}`;
  const temps = r.rows.map((x) => `${x.label} ${signed(x.range.best)} °C (${x.range.low.toFixed(1)} to ${x.range.high.toFixed(1)})`).join(', ');
  let line = `${r.period.from}–${r.period.to}: ${temps}. Best estimate and very likely range, against ${d.baseline}.`;
  if (r.period.to >= 2100) {
    const sea = featured(d).filter((s) => s.seaLevel2100).map((s) => `${s.seaLevel2100!.low.toFixed(2)} to ${s.seaLevel2100!.high.toFixed(2)} m (${s.label})`).join(', ');
    if (sea) line += ` By 2100 global sea level is likely to be ${sea} higher than in ${d.seaLevelBaseline}.`;
  }
  return line;
}

/** SVG geometry: one range bar per featured scenario in each of the three periods, on a 0 to 6 degree axis. */
export function chartGeometry(d: Ar6Data, w: number, h: number, pad = 6) {
  const yMax = 6, y = (v: number) => h - pad - (v / yMax) * (h - 2 * pad);
  const groupW = (w - 2 * pad) / d.periods.length, f = featured(d);
  const marks = d.periods.flatMap((p, pi) => f.map((s, si) => {
    const r = s.temperature[p.id], x = pad + groupW * pi + groupW * ((si + 1) / (f.length + 1));
    return { period: p.id, scenario: s.id, x, yBest: y(r.best), yLow: y(r.low), yHigh: y(r.high) };
  }));
  const groups = d.periods.map((p, pi) => ({ period: p.id, x: pad + groupW * pi, w: groupW }));
  return { marks, groups, y, yMax, ticks: [0, 1, 2, 3, 4, 5, 6] };
}
