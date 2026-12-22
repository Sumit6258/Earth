export interface GistempMeta {
  years: number[]; nLat: number; nLon: number; cellDeg: number; baseline: string; units: string; retrievedAt: string;
  /** false when the 2×2° grid could not be read: the global means still work, the map does not. */
  hasGrid?: boolean; gridNote?: string;
  global: { year: number; anomaly: number | null }[]; globalNote: string;
  source: { name: string; url: string; citation: string; license: string };
}
export interface Gistemp { meta: GistempMeta; frames: Uint8Array }
export type TemperatureReading = { kind: 'observed'; year: number; globalMean: number | null } | { kind: 'none'; reason: string };

export const hasMap = (g: Gistemp) => g.meta.hasGrid !== false && g.frames.length > 0;

export async function loadGistemp(): Promise<Gistemp> {
  const m = await fetch('data/gistemp-annual.json');
  if (!m.ok) throw new Error(`temperature data HTTP ${m.status}`);
  const meta = (await m.json()) as GistempMeta;
  if (meta.hasGrid === false) return { meta, frames: new Uint8Array(0) };   // global means only
  const b = await fetch('data/gistemp-annual.bin');
  if (!b.ok) throw new Error(`temperature map HTTP ${b.status}`);
  const frames = new Uint8Array(await b.arrayBuffer());
  if (frames.length !== meta.years.length * meta.nLat * meta.nLon) throw new Error('the temperature data is incomplete');
  return { meta, frames };
}

/** One byte per cell: 0 = no data, otherwise (byte - 128) / 10 degrees C. */
export const decodeAnomaly = (byte: number) => (byte === 0 ? null : (byte - 128) / 10);

export function frameFor(g: Gistemp, year: number): Uint8Array | null {
  const i = g.meta.years.indexOf(year), n = g.meta.nLat * g.meta.nLon;
  return i < 0 || !hasMap(g) ? null : g.frames.subarray(i * n, (i + 1) * n);
}

/** The anomaly in the grid cell containing a point, or null (no data, or no such year). */
export function valueAt(g: Gistemp, year: number, latDeg: number, lonDeg: number): number | null {
  const f = frameFor(g, year);
  if (!f) return null;
  const { nLat, nLon, cellDeg } = g.meta;
  const r = Math.min(nLat - 1, Math.max(0, Math.floor((latDeg + 90) / cellDeg)));
  const c = Math.min(nLon - 1, Math.floor(((((lonDeg + 180) % 360) + 360) % 360) / cellDeg));
  return decodeAnomaly(f[r * nLon + c]);
}

/** What the analysis can honestly say about a year. */
export function temperatureAtYear(g: Gistemp, year: number): TemperatureReading {
  const ys = g.meta.years, first = ys[0], last = ys[ys.length - 1];
  if (year < first) return { kind: 'none', reason: `NASA's gridded analysis starts in ${first}; there is no global map before that.` };
  if (year > last) return { kind: 'none', reason: `The latest complete year in the analysis is ${last}.` };
  if (!ys.includes(year)) return { kind: 'none', reason: `The analysis has no complete year for ${year}.` };
  return { kind: 'observed', year, globalMean: g.meta.global.find((x) => x.year === year)?.anomaly ?? null };
}
