import type { TimeStore } from '../app/time';
import type { CameraRig } from '../render/shared/rig';
import type { Co2Data } from '../data/co2';
import type { Gistemp } from '../data/gistemp';
import { futureLine, type Ar6Data } from '../data/ar6';
import { seriesLine, type SeriesData } from '../data/series';
import { activeChapter, co2Line, localProgress, poseAt, warmingLine, yearAt, type Chapter } from './chapters';

export interface StoryDeps {
  sections: HTMLElement[]; time: TimeStore; root: HTMLElement;
  setRig(r: CameraRig): void; setTemperature(on: boolean): void;
  gistemp: Gistemp | null; co2: Co2Data | null; ar6: Ar6Data | null; observedMax: number | null; series: Record<string, SeriesData>;
  onChapter?(id: string): void;
}

type Kind = NonNullable<Chapter['years']>;
export type PlayDeps = Pick<StoryDeps, 'gistemp' | 'co2' | 'ar6' | 'observedMax' | 'series'>;

/** The years a chapter plays through, from whatever data actually loaded; null if it did not. A chapter with no data is left out of the story. */
export function spanFor(d: PlayDeps, kind: Kind): [number, number] | null {
  if (kind === 'temperature') { const ys = d.gistemp?.meta.years; return ys?.length ? [ys[0], ys[ys.length - 1]] : null; }
  if (kind === 'co2') { const a = d.co2?.annual; return a?.length ? [a[0].year, a[a.length - 1].year] : null; }
  if (kind === 'scenarios') { const last = d.ar6?.periods[d.ar6.periods.length - 1]?.to; return d.ar6 && d.observedMax !== null && last ? [d.observedMax + 1, last] : null; }
  const s = d.series[kind.slice(7)]; return s ? [s.years[0], s.years[s.years.length - 1]] : null;
}
export function lineFor(d: PlayDeps, kind: Kind, year: number): string {
  if (kind === 'temperature') return warmingLine(d.gistemp!.meta.global, year);
  if (kind === 'co2') return co2Line(d.co2!.annual, year);
  if (kind === 'scenarios') return futureLine(d.ar6!, year);
  return seriesLine(d.series[kind.slice(7)], year);
}

/** Chapters are declared in the HTML; the camera targets are data-cam-* attributes on each section. */
export function readChapters(sections: HTMLElement[]): Chapter[] {
  return sections.map((s) => ({
    id: s.dataset.chapter ?? '',
    cam: { lon: Number(s.dataset.camLon), lat: Number(s.dataset.camLat), alt: Number(s.dataset.camAlt) },
    years: (['temperature', 'co2', 'scenarios'].includes(s.dataset.years ?? '') || (s.dataset.years ?? '').startsWith('series:') ? s.dataset.years : undefined) as Chapter['years'],
    panel: s.dataset.panel || undefined,
    layer: s.dataset.layer === 'temperature' ? 'temperature' : undefined,
    ending: s.hasAttribute('data-ending'),
  }));
}

/** Turns scroll position into: camera pose, the shared year, which layer is on, which instruments show, and the story's sentences. Engine-agnostic. */
export class StoryController {
  readonly chapters: Chapter[];
  progress = 0;
  index = 0;
  private temp = false;
  private lastId = '';
  private lines = new Map<HTMLElement, string>();
  constructor(private d: StoryDeps) { this.chapters = readChapters(d.sections); }

  get chapterId() { return this.chapters[this.index]?.id ?? ''; }

  update(scrollY: number) {
    if (document.documentElement.dataset.mode === 'explore') return; // free exploration owns the camera
    const vh = window.innerHeight, rects = this.d.sections.map((s) => s.getBoundingClientRect());
    const tops = rects.map((r) => r.top + scrollY), i = activeChapter(tops, scrollY, vh), c = this.chapters[i];
    const t = localProgress(tops[i], rects[i].height, scrollY, vh);
    if (c.id !== this.lastId) { this.lastId = c.id; this.d.onChapter?.(c.id); }
    this.index = i; this.progress = t;
    this.d.setRig(poseAt(this.chapters, i, t));
    this.d.root.dataset.chapter = c.id;
    this.d.root.dataset.reveal = c.ending && t > 0.3 ? 'on' : 'off';
    const wantTemp = c.layer === 'temperature';
    if (wantTemp !== this.temp) { this.temp = wantTemp; this.d.setTemperature(wantTemp); }
    if (c.panel) this.d.root.dataset.panel = c.panel; else delete this.d.root.dataset.panel;
    const span = c.years ? spanFor(this.d, c.years) : null;
    if (c.years && span) {
      const year = yearAt(t, span[0], span[1]);
      this.d.time.set(year);
      const line = lineFor(this.d, c.years, year);
      const el = this.d.sections[i].querySelector<HTMLElement>('[data-story-line]');
      if (el && this.lines.get(el) !== line) { this.lines.set(el, line); el.textContent = line; }
    }
  }
}
