import { toQuery, type ShareState, type Scenario } from './deeplink';
import type { TimeStore } from './time';

const SCENARIOS: string[] = ['ssp119', 'ssp245', 'ssp585'];

export interface ShareEnv {
  mode: 'story' | 'explore'; chapter: string; year: number;
  rig: { lon: number; lat: number; alt: number } | null; temperatureOn: boolean; scenario: string | null;
}

/** What a link to the current view must carry. In the story that is just the chapter; in free exploration it is the whole state. */
export function captureShare(e: ShareEnv): ShareState {
  if (e.mode === 'story') return e.chapter && e.chapter !== 'living-planet' ? { chapter: e.chapter } : {};
  const s: ShareState = { view: 'three', year: e.year };
  if (e.rig) { s.lat = e.rig.lat; s.lon = e.rig.lon; s.alt = e.rig.alt; }
  if (e.temperatureOn) s.layers = ['temperature'];
  if (e.scenario && SCENARIOS.includes(e.scenario)) s.scenario = e.scenario as Scenario;
  return s;
}

export const shareHref = (origin: string, pathname: string, s: ShareState) => { const q = toQuery(s); return `${origin}${pathname}${q ? `?${q}` : ''}`; };

export interface ApplyDeps { time: TimeStore; range: [number, number] | null; setTemperature(on: boolean): void; setScenario(id: Scenario): void }

/** Puts a (validated) shared state back. Returns true if it is a free-exploration state, which the caller must enter before the story starts. */
export function applyShare(s: ShareState, d: ApplyDeps): boolean {
  if (s.year !== undefined) d.time.set(d.range ? Math.min(d.range[1], Math.max(d.range[0], s.year)) : s.year);
  if (s.layers?.includes('temperature')) d.setTemperature(true);
  if (s.scenario) d.setScenario(s.scenario);
  return s.lat !== undefined || s.year !== undefined || !!s.layers?.length || s.scenario !== undefined;
}
