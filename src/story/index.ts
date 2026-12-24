import type { TimeStore } from '../app/time';
import type { CameraRig } from '../render/shared/rig';
import type { Co2Data } from '../data/co2';
import type { Gistemp } from '../data/gistemp';
import type { Ar6Data } from '../data/ar6';
import { fromQuery } from '../app/deeplink';
import type { SeriesData } from '../data/series';
import { StoryController, spanFor } from './controller';

export interface StoryOptions {
  time: TimeStore; setRig(r: CameraRig): void; gistemp: Gistemp | null; co2: Co2Data | null; ar6: Ar6Data | null; observedMax: number | null; series: Record<string, SeriesData>;
  engine: 'gsap' | 'native'; reduced: boolean;
}

/** Starts the scroll story if the page has chapters. Falls back to native scroll events if GSAP cannot load, and says so in stats(). */
export async function initStory(o: StoryOptions) {
  // A chapter is only in the story if the data behind it really loaded: no empty chapters, no invented numbers.
  const kindOf = (el: HTMLElement) => el.dataset.years as NonNullable<import('./chapters').Chapter['years']> | undefined;
  const sections = [...document.querySelectorAll<HTMLElement>('#story [data-chapter]')].filter((el) => {
    const k = kindOf(el);
    if (!k || spanFor(o, k)) return true;
    el.remove();
    return false;
  });
  if (!sections.length) return null;
  const setTemperature = (on: boolean) => {
    const box = document.querySelector<HTMLInputElement>('#temp-on');
    if (box && box.checked !== on) { box.checked = on; box.dispatchEvent(new Event('change')); }
  };
  const ctl = new StoryController({ sections, time: o.time, root: document.body, setRig: o.setRig, setTemperature, gistemp: o.gistemp, co2: o.co2, ar6: o.ar6, observedMax: o.observedMax, series: o.series,
    onChapter: (id) => document.querySelectorAll<HTMLElement>('#chapter-rail [data-nav]').forEach((b) => b.setAttribute('aria-current', String(b.dataset.nav === id))) });
  const update = (y: number) => ctl.update(y);
  let engine = 'native';
  let live: { count(): number; scrubbed(): number } | null = null;
  if (o.engine === 'gsap') {
    try {
      const { attachGsap } = await import('./gsap-adapter');
      live = attachGsap(update, sections, o.reduced);
      engine = 'gsap';
    } catch (e) { console.warn(`GSAP could not start (${e instanceof Error ? e.message : String(e)}); using native scroll events`); }
  }
  if (engine === 'native') {
    const f = () => update(window.scrollY);
    window.addEventListener('scroll', f, { passive: true });
    window.addEventListener('resize', f);
  }

  // chapter rail: keyboard-reachable jumps; native smooth scrolling, nothing hijacked
  const rail = document.querySelector<HTMLElement>('#chapter-rail');
  if (rail) {
    for (const s of sections) {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.nav = s.dataset.chapter; b.textContent = s.dataset.title ?? s.dataset.chapter ?? '';
      b.addEventListener('click', () => s.scrollIntoView({ behavior: o.reduced ? 'auto' : 'smooth', block: 'start' }));
      rail.append(b);
    }
    rail.hidden = false;
  }

  // free exploration <-> story
  const toggle = document.querySelector<HTMLButtonElement>('#mode-toggle');
  let savedY = 0; // hiding the story collapses the page, so remember where the visitor was
  const setMode = (m: 'story' | 'explore') => {
    if (m === 'explore') savedY = window.scrollY;
    document.documentElement.dataset.mode = m;
    if (toggle) toggle.textContent = m === 'story' ? 'Explore freely' : 'Back to the story';
    if (m === 'story') { window.scrollTo(0, savedY); update(savedY); }
  };
  if (toggle) toggle.textContent = document.documentElement.dataset.mode === 'explore' ? 'Back to the story' : 'Explore freely';
  toggle?.addEventListener('click', () => setMode(document.documentElement.dataset.mode === 'explore' ? 'story' : 'explore'));

  const want = fromQuery(location.search).state.chapter;
  const target = sections.find((s) => s.dataset.chapter === want);
  if (target) window.scrollTo(0, target.getBoundingClientRect().top + window.scrollY);
  update(window.scrollY);
  return { controller: ctl, stats: () => ({ engine, triggers: live?.count() ?? 0, scrubbed: live?.scrubbed() ?? 0 }), setMode };
}
