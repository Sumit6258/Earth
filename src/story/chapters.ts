import { interpolateRig, type CameraRig } from '../render/shared/rig';

/** A chapter of the scroll story. Camera targets live in the HTML (data-cam-*), so the page is the single source of truth. */
export interface Chapter { id: string; cam: { lon: number; lat: number; alt: number }; years?: 'temperature' | 'co2' | 'scenarios' | `series:${string}`; layer?: 'temperature'; panel?: string; ending?: boolean }

/** The first part of each chapter is the flight from the previous chapter's view; the rest is a hold while the year or text plays. */
export const TRAVEL = 0.28;

const rigOf = (c: Chapter['cam']): CameraRig => ({ lon: c.lon, lat: c.lat, alt: c.alt, heading: 0, pitch: -90, roll: 0, fovV: 38 });
export const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Camera at local progress t (0..1) of chapter i. Chapter 0 is a pure hold. */
export function poseAt(chapters: Chapter[], i: number, t: number): CameraRig {
  const to = rigOf(chapters[i].cam);
  if (i === 0) return to;
  return interpolateRig(rigOf(chapters[i - 1].cam), to, ease(clamp01(t / TRAVEL)));
}

/** The year shown at local progress t: hold the first year, play through the record, hold the last. Years are whole numbers: never interpolated data. */
export const yearAt = (t: number, first: number, last: number) => Math.round(first + clamp01((t - 0.12) / 0.76) * (last - first));

/** The current chapter: the last one whose top is above 60% of the viewport height. */
export function activeChapter(tops: number[], scrollY: number, vh: number): number {
  let a = 0;
  tops.forEach((top, i) => { if (scrollY + vh * 0.6 >= top) a = i; });
  return a;
}

/** 0 when the chapter's top reaches the top of the viewport, 1 when its bottom reaches the bottom. */
export const localProgress = (top: number, height: number, scrollY: number, vh: number) => clamp01((scrollY - top) / Math.max(1, height - vh));

const signed = (v: number, d = 2) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}`;

/** Sentences are built from the loaded data, never typed in. */
export function warmingLine(global: { year: number; anomaly: number | null }[], year: number): string {
  const g = global.find((x) => x.year === year);
  if (!g || g.anomaly === null) return `${year}: no global mean for this year.`;
  const have = global.filter((x): x is { year: number; anomaly: number } => x.anomaly !== null);
  const warmest = have.reduce((a, b) => (b.anomaly > a.anomaly ? b : a));
  return `${year}: ${signed(g.anomaly)} °C against 1951–1980, the mean of the grid cells that have data. Warmest year in this record: ${warmest.year} (${signed(warmest.anomaly)} °C).`;
}

export function co2Line(annual: { year: number; ppm: number }[], year: number): string {
  const row = annual.find((x) => x.year === year);
  if (!row) return `${year}: no measurement.`;
  const first = annual[0];
  return year === first.year ? `${year}: ${row.ppm.toFixed(2)} ppm at Mauna Loa, the first full year of direct measurement.` : `${year}: ${row.ppm.toFixed(2)} ppm at Mauna Loa, ${signed(row.ppm - first.ppm, 1)} ppm since ${first.year}.`;
}
