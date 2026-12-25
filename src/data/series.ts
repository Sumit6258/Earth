export interface SeriesData {
  id: string; title: string; label: string; unit: string; decimals: number; extreme: 'min' | 'max' | null; note: string;
  /** anomalies: show a sign and the baseline they are measured against */
  signed?: boolean; baseline?: string;
  years: number[]; values: number[]; retrievedAt: string;
  source: { name: string; url: string; citation: string; license: string; file?: string };
}
export type SeriesReading =
  | { kind: 'observed'; year: number; value: number; firstYear: number; sinceFirst: number; record: { year: number; value: number } | null }
  | { kind: 'none'; reason: string };

export async function loadSeries(id: string): Promise<SeriesData> {
  const r = await fetch(`data/series-${id}.json`);
  if (!r.ok) throw new Error(`series ${id} HTTP ${r.status}`);
  const s = (await r.json()) as SeriesData;
  if (!s.years?.length || s.years.length !== s.values?.length) throw new Error(`series ${id} is incomplete`);
  return s;
}

const signed = (v: number, d: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}`;
/** A value as people read it: anomalies carry their sign. */
export const fmt = (s: SeriesData, v: number) => (s.signed ? signed(v, s.decimals) : v.toFixed(s.decimals));

/** What the record says about a year, or an honest reason it says nothing. `record` is the extreme up to and including that year (no spoilers). */
export function seriesAt(s: SeriesData, year: number): SeriesReading {
  const first = s.years[0], last = s.years[s.years.length - 1], i = s.years.indexOf(year);
  if (year < first) return { kind: 'none', reason: `No measurements before ${first}.` };
  if (year > last) return { kind: 'none', reason: `The latest year in this record is ${last}.` };
  if (i < 0) return { kind: 'none', reason: `This record has no value for ${year}.` };
  let record: { year: number; value: number } | null = null;
  if (s.extreme) for (let k = 0; k <= i; k++) if (!record || (s.extreme === 'min' ? s.values[k] < record.value : s.values[k] > record.value)) record = { year: s.years[k], value: s.values[k] };
  return { kind: 'observed', year, value: s.values[i], firstYear: first, sinceFirst: s.values[i] - s.values[0], record };
}

/** The story's sentence for a year: built from the record only. */
export function seriesLine(s: SeriesData, year: number): string {
  const r = seriesAt(s, year);
  if (r.kind === 'none') return `${year}: ${r.reason}`;
  let line = `${year}: ${s.label}: ${fmt(s, r.value)} ${s.unit}`;
  if (s.baseline) line += ` against ${s.baseline}.`;                                   // an anomaly already says how far it is from normal
  else line += year === r.firstYear ? ', the first year of the record.' : `, ${signed(r.sinceFirst, s.decimals)} ${s.unit} since ${r.firstYear}.`;
  if (r.record && s.extreme) {
    const word = s.extreme === 'min' ? 'Lowest' : 'Highest';
    line += r.record.year === year ? ` The ${word.toLowerCase()} so far.` : ` ${word} so far: ${r.record.year} (${fmt(s, r.record.value)} ${s.unit}).`;
  }
  return line;
}

/** A line chart on a w x h canvas. y covers the data with a margin; x covers the years. */
export function seriesChart(s: SeriesData, w: number, h: number, pad = 6) {
  const lo = Math.min(...s.values), hi = Math.max(...s.values), m = (hi - lo || 1) * 0.1, y0 = lo - m, y1 = hi + m;
  const first = s.years[0], last = s.years[s.years.length - 1];
  const x = (yr: number) => pad + ((yr - first) / Math.max(1, last - first)) * (w - 2 * pad);
  const y = (v: number) => h - pad - ((v - y0) / (y1 - y0)) * (h - 2 * pad);
  const path = s.years.map((yr, i) => `${i ? 'L' : 'M'}${x(yr).toFixed(1)},${y(s.values[i]).toFixed(1)}`).join(' ');
  return { path, x, y };
}
